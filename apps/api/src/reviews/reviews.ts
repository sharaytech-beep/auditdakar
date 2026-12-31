import {
  Controller,
  Get,
  HttpCode,
  Injectable,
  Module,
  NotFoundException,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  noteReplySchema,
  reasonSchema,
  reviewNoteSchema,
  ROLE_LABELS,
  visaCircuit,
} from '@audit/shared';
import type { z } from 'zod';
import { actor } from '../core/context';
import { Db, type Tx } from '../core/db';
import { conflict, DocBody, forbidden, Id, ZBody } from '../core/http';
import { missionAccess, userNames, worksheetAccess } from '../missions/access';
import { contentHash } from '../worksheets/content';

@Injectable()
export class ReviewsService {
  constructor(private readonly db: Db) {}

  // --- Notes de revue
  notes(missionId: string, filter: { mine?: boolean; worksheetId?: string }) {
    return this.db.tenant(async (tx) => {
      await missionAccess(tx, missionId);
      const me = actor().userId;
      const notes = await tx.reviewNote.findMany({
        where: {
          missionId,
          worksheetId: filter.worksheetId,
          ...(filter.mine
            ? { status: { not: 'CLOTURE' }, OR: [{ assigneeId: me }, { authorId: me }] }
            : {}),
        },
        include: {
          replies: { orderBy: { createdAt: 'asc' } },
          worksheet: { select: { title: true, cycleCode: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
      const names = await userNames(
        tx,
        notes.flatMap((n) => [n.authorId, n.assigneeId, ...n.replies.map((r) => r.authorId)]),
      );
      return notes.map((n) => ({
        ...n,
        author: names[n.authorId],
        assignee: n.assigneeId ? names[n.assigneeId] : null,
        replies: n.replies.map((r) => ({ ...r, author: names[r.authorId] })),
      }));
    });
  }
  create(b: z.infer<typeof reviewNoteSchema>) {
    return this.db.tenant(async (tx) => {
      const { mission, worksheet } = await worksheetAccess(tx, b.worksheetId, 'note.create');
      if (worksheet.locked)
        throw conflict('FEUILLE_VERROUILLEE', 'Feuille verrouillée par le dernier visa');
      if (b.assigneeId && !mission.members.some((m) => m.userId === b.assigneeId))
        throw new NotFoundException();
      if (
        b.procedureId &&
        !(await tx.procedure.findFirst({
          where: { id: b.procedureId, worksheetId: b.worksheetId },
        }))
      )
        throw new NotFoundException();
      return tx.reviewNote.create({
        data: {
          cabinetId: actor().cabinetId,
          missionId: mission.id,
          authorId: actor().userId,
          ...b,
        },
      });
    });
  }
  private async note(tx: Tx, id: string) {
    const note = await tx.reviewNote.findUnique({ where: { id } });
    if (!note) throw new NotFoundException();
    const access = await missionAccess(tx, note.missionId, 'note.reply');
    if (note.status === 'CLOTURE') throw conflict('NOTE_CLOTUREE', 'Cette note est clôturée');
    return { note, ...access };
  }
  reply(id: string, text: string) {
    return this.db.tenant(async (tx) => {
      const { note } = await this.note(tx, id);
      const r = await tx.noteReply.create({
        data: { cabinetId: actor().cabinetId, noteId: id, authorId: actor().userId, text },
      });
      // Une réponse de l'auteur de la note rouvre la question ; celle d'un autre la passe à « Répondu ».
      await tx.reviewNote.update({
        where: { id },
        data: { status: note.authorId === actor().userId ? 'OUVERT' : 'REPONDU' },
      });
      return r;
    });
  }
  async close(id: string) {
    await this.db.tenant(async (tx) => {
      const { note, role } = await this.note(tx, id);
      if (note.authorId !== actor().userId && role !== 'ASSOCIE')
        throw forbidden("Seul l'auteur de la note ou l'associé peut la clôturer");
      await tx.reviewNote.update({
        where: { id },
        data: { status: 'CLOTURE', closedAt: new Date() },
      });
    });
  }
  async remind(id: string) {
    await this.db.tenant(async (tx) => {
      const { note } = await this.note(tx, id);
      if (note.authorId !== actor().userId)
        throw forbidden("Seul l'auteur de la note peut relancer");
      await tx.reviewNote.update({ where: { id }, data: { remindedAt: new Date() } });
    });
  }

  // --- Visas
  /** Appose le prochain visa du circuit. Le dernier exige des notes closes et verrouille la feuille. */
  sign(worksheetId: string) {
    return this.db.tenant(async (tx) => {
      const { mission, role } = await worksheetAccess(tx, worksheetId, 'visa.sign');
      await tx.$queryRaw`SELECT id FROM worksheets WHERE id = ${worksheetId}::uuid FOR UPDATE`;
      const circuit = visaCircuit(mission);
      const active = await tx.visa.findMany({ where: { worksheetId, revokedAt: null } });
      const level = active.length;
      const expected = circuit[level];
      if (!expected) throw conflict('CIRCUIT_COMPLET', 'Tous les visas sont déjà apposés');
      if (role !== expected)
        throw forbidden(`Le prochain visa revient au rôle : ${ROLE_LABELS[expected]}`);
      if (active.some((v) => v.userId === actor().userId))
        throw forbidden('Une même personne ne peut pas viser deux niveaux');
      if (await tx.procedure.count({ where: { worksheetId, status: 'A_FAIRE' } }))
        throw conflict('DILIGENCES_RESTANTES', 'Des diligences sont encore à faire');
      if (
        await tx.document.count({
          where: { worksheetId, deletedAt: null, status: { in: ['EN_ATTENTE', 'ANALYSE'] } },
        })
      )
        throw conflict('PIECES_EN_ANALYSE', "Des pièces sont encore en cours d'envoi ou d'analyse");
      const last = level === circuit.length - 1;
      if (
        last &&
        (await tx.reviewNote.count({ where: { worksheetId, status: { not: 'CLOTURE' } } }))
      )
        throw conflict(
          'NOTES_OUVERTES',
          'Des notes de revue sont encore ouvertes sur cette feuille',
        );
      const hash = await contentHash(tx, worksheetId);
      if (active.some((v) => v.contentHash !== hash))
        throw conflict(
          'CONTENU_MODIFIE',
          'Le contenu ne correspond plus au visa précédent : rouvrez la feuille',
        );
      const visa = await tx.visa.create({
        data: {
          cabinetId: actor().cabinetId,
          missionId: mission.id,
          worksheetId,
          level,
          role: expected,
          userId: actor().userId,
          contentHash: hash,
        },
      });
      if (last) await tx.worksheet.update({ where: { id: worksheetId }, data: { locked: true } });
      return { ...visa, locked: last };
    });
  }
  /** Réouverture motivée : tous les visas actifs sont annulés, mais conservés dans l'historique. */
  async reopen(worksheetId: string, reason: string) {
    await this.db.tenant(async (tx) => {
      const { worksheet } = await worksheetAccess(tx, worksheetId, 'worksheet.reopen');
      const { count } = await tx.visa.updateMany({
        where: { worksheetId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: reason, revokedById: actor().userId },
      });
      if (!count) throw conflict('NON_VISEE', "Cette feuille n'est pas visée");
      if (worksheet.locked)
        await tx.worksheet.update({ where: { id: worksheetId }, data: { locked: false } });
    });
  }
}

@ApiTags('Revue et visas')
@Controller()
class ReviewsController {
  constructor(private readonly s: ReviewsService) {}
  @Get('missions/:id/notes') notes(
    @Id() id: string,
    @Query('mine') mine?: string,
    @Query('worksheet') worksheet?: string,
  ) {
    return this.s.notes(id, {
      mine: mine === '1',
      worksheetId: worksheet && /^[0-9a-f-]{36}$/i.test(worksheet) ? worksheet : undefined,
    });
  }
  @Post('notes') @DocBody(reviewNoteSchema) create(
    @ZBody(reviewNoteSchema) b: z.infer<typeof reviewNoteSchema>,
  ) {
    return this.s.create(b);
  }
  @Post('notes/:id/replies') @DocBody(noteReplySchema) reply(
    @Id() id: string,
    @ZBody(noteReplySchema) b: z.infer<typeof noteReplySchema>,
  ) {
    return this.s.reply(id, b.text);
  }
  @Post('notes/:id/close') @HttpCode(204) close(@Id() id: string) {
    return this.s.close(id);
  }
  @Post('notes/:id/remind') @HttpCode(204) remind(@Id() id: string) {
    return this.s.remind(id);
  }
  @Post('worksheets/:id/visas') sign(@Id() id: string) {
    return this.s.sign(id);
  }
  @Post('worksheets/:id/reopen') @HttpCode(204) @DocBody(reasonSchema) reopen(
    @Id() id: string,
    @ZBody(reasonSchema) b: z.infer<typeof reasonSchema>,
  ) {
    return this.s.reopen(id, b.reason);
  }
}
@Module({ controllers: [ReviewsController], providers: [ReviewsService] })
export class ReviewsModule {}
