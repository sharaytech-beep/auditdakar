import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Module,
  NotFoundException,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  addProcedureSchema,
  anomalySchema,
  answerSchema,
  createWorksheetSchema,
  crossRefSchema,
  procedureSchema,
  reasonSchema,
  visaCircuit,
  worksheetSchema,
} from '@audit/shared';
import type { z } from 'zod';
import { actor } from '../core/context';
import { auditEvent, Db, type Tx } from '../core/db';
import { badRequest, conflict, DocBody, Id, ZBody } from '../core/http';
import { missionAccess, userNames, worksheetAccess } from '../missions/access';
import { EMPTY_TEXT } from '../missions/missions';
import { contentHash } from './content';

@Injectable()
export class WorksheetsService {
  constructor(private readonly db: Db) {}

  /** Droit d'écriture + feuille non visée : modifier un contenu déjà visé invaliderait le visa. */
  private async editable(tx: Tx, worksheetId: string) {
    const access = await worksheetAccess(tx, worksheetId, 'worksheet.write');
    // Verrou de ligne : une modification et un visa simultanés ne peuvent pas se croiser.
    await tx.$queryRaw`SELECT id FROM worksheets WHERE id = ${worksheetId}::uuid FOR UPDATE`;
    if (await tx.visa.count({ where: { worksheetId, revokedAt: null } }))
      throw conflict(
        'FEUILLE_VISEE',
        'Feuille déjà visée : demandez sa réouverture pour la modifier',
      );
    return access;
  }

  detail(id: string) {
    return this.db.tenant(async (tx) => {
      const { worksheet, mission, role } = await worksheetAccess(tx, id);
      const [procedures, answers, crossRefs, visas, anomalies, documents, siblings] = [
        await tx.procedure.findMany({ where: { worksheetId: id }, orderBy: { position: 'asc' } }),
        await tx.questionAnswer.findMany({
          where: { worksheetId: id },
          orderBy: { position: 'asc' },
        }),
        await tx.crossRef.findMany({ where: { worksheetId: id } }),
        await tx.visa.findMany({ where: { worksheetId: id }, orderBy: { signedAt: 'asc' } }),
        await tx.anomaly.findMany({ where: { worksheetId: id }, orderBy: { createdAt: 'asc' } }),
        await tx.document.findMany({
          where: { worksheetId: id, deletedAt: null },
          orderBy: { createdAt: 'asc' },
        }),
        await tx.worksheet.findMany({
          where: { missionId: mission.id },
          select: { id: true, title: true, cycleCode: true },
        }),
      ];
      const names = await userNames(tx, [
        worksheet.updatedBy,
        ...visas.map((v) => v.userId),
        ...documents.map((d) => d.uploadedBy),
      ]);
      const hash = await contentHash(tx, id);
      return {
        ...worksheet,
        procedures,
        answers,
        anomalies,
        myRole: role,
        missionStatus: mission.status,
        entity: mission.entity.name,
        fiscalYear: mission.fiscalYear,
        updatedByName: names[worksheet.updatedBy ?? ''] ?? null,
        circuit: visaCircuit(mission),
        siblings: siblings.filter((s) => s.id !== id),
        crossRefs: crossRefs.map((r) => ({
          ...r,
          target: siblings.find((s) => s.id === r.targetWorksheetId) ?? null,
        })),
        visas: visas.map((v) => ({
          ...v,
          userName: names[v.userId],
          intact: v.revokedAt ? null : v.contentHash === hash,
        })),
        documents: documents.map((d) => ({
          id: d.id,
          name: d.name,
          version: d.version,
          lineageId: d.lineageId,
          size: d.size,
          status: d.status,
          mimeType: d.mimeType,
          procedureId: d.procedureId,
          uploadedBy: names[d.uploadedBy],
          createdAt: d.createdAt,
        })),
      };
    });
  }
  create(missionId: string, b: z.infer<typeof createWorksheetSchema>) {
    return this.db.tenant(async (tx) => {
      await missionAccess(tx, missionId, 'worksheet.write');
      return tx.worksheet.create({
        data: {
          cabinetId: actor().cabinetId,
          missionId,
          ...b,
          findings: EMPTY_TEXT,
          conclusion: EMPTY_TEXT,
          updatedBy: actor().userId,
        },
      });
    });
  }
  /**
   * Suppression motivée d'une feuille créée à tort. Refusée dès qu'il existe une trace de revue (visa, même annulé, ou
   * note), une pièce ou une référence depuis une autre feuille. Le contenu effacé reste lisible dans la piste d'audit.
   */
  async remove(id: string, reason: string) {
    await this.db.tenant(async (tx) => {
      const { worksheet, mission } = await worksheetAccess(tx, id, 'worksheet.delete');
      await tx.$queryRaw`SELECT id FROM worksheets WHERE id = ${id}::uuid FOR UPDATE`;
      const where = { worksheetId: id };
      if ((await tx.visa.count({ where })) || (await tx.reviewNote.count({ where })))
        throw conflict(
          'FEUILLE_REVUE',
          'Cette feuille porte une trace de revue (visa ou note) : elle doit rester au dossier',
        );
      if (
        await tx.document.count({
          where: { ...where, deletedAt: null, status: { in: ['DISPONIBLE', 'ANALYSE'] } },
        })
      )
        throw conflict('PIECES_JOINTES', "Retirez d'abord les pièces jointes à cette feuille");
      const refs = await tx.crossRef.findMany({
        where: { targetWorksheetId: id },
        include: { worksheet: { select: { cycleCode: true, title: true } } },
      });
      if (refs.length)
        throw conflict(
          'FEUILLE_CITEE',
          `Retirez d'abord les références à cette feuille depuis : ${[...new Set(refs.map((r) => `${r.worksheet.cycleCode} · ${r.worksheet.title}`))].join(', ')}`,
        );
      await auditEvent(
        tx,
        'feuille.suppression',
        { type: 'worksheets', id, missionId: mission.id },
        { cycle: worksheet.cycleCode, titre: worksheet.title, motif: reason },
      );
      // Envois abandonnés ou refusés : plus rattachés à rien.
      await tx.document.updateMany({
        where: { ...where, deletedAt: null },
        data: { deletedAt: new Date(), deletedReason: reason },
      });
      await tx.leadComment.updateMany({ where, data: { worksheetId: null } });
      // Une table après l'autre, et non en cascade : chaque ligne effacée est journalisée avec sa mission.
      await tx.anomaly.deleteMany({ where });
      await tx.crossRef.deleteMany({ where });
      await tx.questionAnswer.deleteMany({ where });
      await tx.procedure.deleteMany({ where });
      await tx.worksheet.delete({ where: { id } });
    });
  }
  /** Version optimiste : si un collègue a enregistré entre-temps, rien n'est écrasé. */
  save(id: string, b: z.infer<typeof worksheetSchema>) {
    return this.db.tenant(async (tx) => {
      await this.editable(tx, id);
      const { version, ...content } = b;
      const { count } = await tx.worksheet.updateMany({
        where: { id, version },
        data: {
          ...content,
          version: version + 1,
          updatedBy: actor().userId,
          updatedAt: new Date(),
        },
      });
      if (!count)
        throw conflict(
          'CONFLIT_VERSION',
          'Cette feuille a été modifiée par un collègue : rechargez-la avant d’enregistrer',
        );
      return { version: version + 1 };
    });
  }
  async updateProcedure(id: string, b: z.infer<typeof procedureSchema>) {
    await this.db.tenant(async (tx) => {
      const p = await tx.procedure.findUnique({ where: { id } });
      if (!p) throw new NotFoundException();
      await this.editable(tx, p.worksheetId);
      await tx.procedure.update({
        where: { id },
        data: { ...b, updatedBy: actor().userId, updatedAt: new Date() },
      });
    });
  }
  addProcedure(worksheetId: string, label: string) {
    return this.db.tenant(async (tx) => {
      await this.editable(tx, worksheetId);
      const last = await tx.procedure.aggregate({
        where: { worksheetId },
        _max: { position: true },
      });
      return tx.procedure.create({
        data: {
          cabinetId: actor().cabinetId,
          worksheetId,
          label,
          position: (last._max.position ?? -1) + 1,
          updatedBy: actor().userId,
        },
      });
    });
  }
  async answer(id: string, b: z.infer<typeof answerSchema>) {
    await this.db.tenant(async (tx) => {
      const q = await tx.questionAnswer.findUnique({ where: { id } });
      if (!q) throw new NotFoundException();
      await this.editable(tx, q.worksheetId);
      const value = b.answer?.trim() || null;
      if (value && q.kind === 'OUI_NON' && !['OUI', 'NON', 'N/A'].includes(value))
        throw badRequest('REPONSE_INVALIDE', 'Réponse attendue : oui, non ou non applicable');
      await tx.questionAnswer.update({
        where: { id },
        data: {
          answer: value,
          comment: b.comment,
          updatedBy: actor().userId,
          updatedAt: new Date(),
        },
      });
    });
  }
  addCrossRef(worksheetId: string, b: z.infer<typeof crossRefSchema>) {
    return this.db.tenant(async (tx) => {
      const { mission } = await this.editable(tx, worksheetId);
      if (
        b.targetWorksheetId &&
        !(await tx.worksheet.findFirst({
          where: { id: b.targetWorksheetId, missionId: mission.id },
        }))
      )
        throw new NotFoundException();
      return tx.crossRef.create({ data: { cabinetId: actor().cabinetId, worksheetId, ...b } });
    });
  }
  async removeCrossRef(id: string) {
    await this.db.tenant(async (tx) => {
      const r = await tx.crossRef.findUnique({ where: { id } });
      if (!r) throw new NotFoundException();
      await this.editable(tx, r.worksheetId);
      await tx.crossRef.delete({ where: { id } });
    });
  }
  addAnomaly(b: z.infer<typeof anomalySchema>) {
    return this.db.tenant(async (tx) => {
      const { mission } = await this.editable(tx, b.worksheetId);
      return tx.anomaly.create({
        data: {
          ...b,
          cabinetId: actor().cabinetId,
          missionId: mission.id,
          amount: BigInt(b.amount),
          createdBy: actor().userId,
        },
      });
    });
  }
  updateAnomaly(id: string, b: z.infer<typeof anomalySchema>) {
    return this.db.tenant(async (tx) => {
      const a = await tx.anomaly.findFirst({ where: { id, worksheetId: b.worksheetId } });
      if (!a) throw new NotFoundException();
      await this.editable(tx, a.worksheetId);
      return tx.anomaly.update({
        where: { id },
        data: {
          description: b.description,
          amount: BigInt(b.amount),
          effect: b.effect,
          corrected: b.corrected,
        },
      });
    });
  }
}

@ApiTags('Feuilles de travail')
@Controller()
class WorksheetsController {
  constructor(private readonly s: WorksheetsService) {}
  @Post('missions/:id/worksheets') @DocBody(createWorksheetSchema) create(
    @Id() id: string,
    @ZBody(createWorksheetSchema) b: z.infer<typeof createWorksheetSchema>,
  ) {
    return this.s.create(id, b);
  }
  @Get('worksheets/:id') detail(@Id() id: string) {
    return this.s.detail(id);
  }
  @Put('worksheets/:id') @DocBody(worksheetSchema) save(
    @Id() id: string,
    @ZBody(worksheetSchema) b: z.infer<typeof worksheetSchema>,
  ) {
    return this.s.save(id, b);
  }
  @Delete('worksheets/:id') @HttpCode(204) @DocBody(reasonSchema) remove(
    @Id() id: string,
    @ZBody(reasonSchema) b: z.infer<typeof reasonSchema>,
  ) {
    return this.s.remove(id, b.reason);
  }
  @Post('worksheets/:id/procedures') @DocBody(addProcedureSchema) addProcedure(
    @Id() id: string,
    @ZBody(addProcedureSchema) b: z.infer<typeof addProcedureSchema>,
  ) {
    return this.s.addProcedure(id, b.label);
  }
  @Patch('procedures/:id') @HttpCode(204) @DocBody(procedureSchema) procedure(
    @Id() id: string,
    @ZBody(procedureSchema) b: z.infer<typeof procedureSchema>,
  ) {
    return this.s.updateProcedure(id, b);
  }
  @Patch('answers/:id') @HttpCode(204) @DocBody(answerSchema) answer(
    @Id() id: string,
    @ZBody(answerSchema) b: z.infer<typeof answerSchema>,
  ) {
    return this.s.answer(id, b);
  }
  @Post('worksheets/:id/cross-refs') @DocBody(crossRefSchema) crossRef(
    @Id() id: string,
    @ZBody(crossRefSchema) b: z.infer<typeof crossRefSchema>,
  ) {
    return this.s.addCrossRef(id, b);
  }
  @Delete('cross-refs/:id') @HttpCode(204) removeCrossRef(@Id() id: string) {
    return this.s.removeCrossRef(id);
  }
  @Post('anomalies') @DocBody(anomalySchema) anomaly(
    @ZBody(anomalySchema) b: z.infer<typeof anomalySchema>,
  ) {
    return this.s.addAnomaly(b);
  }
  @Put('anomalies/:id') @DocBody(anomalySchema) updateAnomaly(
    @Id() id: string,
    @ZBody(anomalySchema) b: z.infer<typeof anomalySchema>,
  ) {
    return this.s.updateAnomaly(id, b);
  }
}
@Module({ controllers: [WorksheetsController], providers: [WorksheetsService] })
export class WorksheetsModule {}
