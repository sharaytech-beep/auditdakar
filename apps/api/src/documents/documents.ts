import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DOCUMENT_TYPES, MAX_DOCUMENT_BYTES, reasonSchema, uuid } from '@audit/shared';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { actor } from '../core/context';
import { randomToken, readToken, sha256 } from '../core/crypto';
import { auditEvent, Db, type Tx } from '../core/db';
import { badRequest, conflict, DocBody, Id, Public, WhenExpired, ZBody } from '../core/http';
import { JobError, Jobs } from '../core/jobs';
import { Storage, type LocalToken } from '../core/storage';
import { missionAccess, userNames } from '../missions/access';
import { matchesType, scan } from './scan';

export const uploadSchema = z
  .strictObject({
    name: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .regex(/^[^\\/\0<>:"|?*]+$/, 'Nom de fichier invalide'),
    mimeType: z.enum(Object.keys(DOCUMENT_TYPES) as [string], 'Type de fichier non autorisé'),
    size: z.number().int().min(1).max(MAX_DOCUMENT_BYTES, 'Fichier limité à 25 Mo'),
    worksheetId: uuid.nullish(),
    procedureId: uuid.nullish(),
    permanentItemId: uuid.nullish(),
    /** Pièce remplacée par cette nouvelle version. */
    replacesId: uuid.nullish(),
  })
  .refine((d) => DOCUMENT_TYPES[d.mimeType]!.includes(d.name.split('.').pop()!.toLowerCase()), {
    path: ['name'],
    message: "L'extension ne correspond pas au type de fichier",
  })
  .refine(
    (d) => !!d.worksheetId !== !!d.permanentItemId,
    'Rattachez la pièce à une feuille ou au dossier permanent',
  );

@Injectable()
export class DocumentsService {
  constructor(
    private readonly db: Db,
    private readonly storage: Storage,
    private readonly jobs: Jobs,
  ) {
    jobs.register('document.scan', (p: { documentId: string }) => this.check(p.documentId));
  }

  /** Une pièce du dossier permanent est accessible depuis toute mission de la même entité. */
  private async access(
    tx: Tx,
    documentId: string,
    permission: 'mission.read' | 'document.write' | 'document.delete',
  ) {
    const doc = await tx.document.findUnique({ where: { id: documentId } });
    if (!doc) throw new NotFoundException();
    const missions = doc.permanentItemId
      ? (
          await tx.mission.findMany({
            where: { entityId: doc.entityId },
            orderBy: { fiscalYear: 'desc' },
            select: { id: true },
          })
        ).map((m) => m.id)
      : [doc.missionId!];
    let error: unknown = new NotFoundException();
    for (const id of missions) {
      try {
        await missionAccess(tx, id, permission);
        return { ...doc, viaMission: id };
      } catch (e) {
        error = e;
      }
    }
    throw error;
  }

  async create(missionId: string, b: z.infer<typeof uploadSchema>) {
    const { cabinetId, userId } = actor();
    const doc = await this.db.tenant(async (tx) => {
      const { mission } = await missionAccess(tx, missionId, 'document.write');
      if (
        b.worksheetId &&
        !(await tx.worksheet.findFirst({ where: { id: b.worksheetId, missionId } }))
      )
        throw new NotFoundException();
      if (
        b.worksheetId &&
        (await tx.visa.count({ where: { worksheetId: b.worksheetId, revokedAt: null } }))
      )
        throw conflict(
          'FEUILLE_VISEE',
          'Feuille déjà visée : demandez sa réouverture pour ajouter une pièce',
        );
      if (
        b.procedureId &&
        !(await tx.procedure.findFirst({
          where: { id: b.procedureId, worksheetId: b.worksheetId ?? undefined },
        }))
      )
        throw new NotFoundException();
      if (
        b.permanentItemId &&
        !(await tx.permanentItem.findFirst({
          where: { id: b.permanentItemId, entityId: mission.entityId },
        }))
      )
        throw new NotFoundException();
      let lineage = { lineageId: randomUUID() as string, version: 1 };
      if (b.replacesId) {
        const old = await tx.document.findFirst({
          where: {
            id: b.replacesId,
            worksheetId: b.worksheetId ?? null,
            permanentItemId: b.permanentItemId ?? null,
          },
        });
        if (!old) throw new NotFoundException();
        const last = await tx.document.aggregate({
          where: { lineageId: old.lineageId },
          _max: { version: true },
        });
        lineage = { lineageId: old.lineageId, version: last._max.version! + 1 };
      }
      return tx.document.create({
        data: {
          cabinetId,
          entityId: mission.entityId,
          missionId: b.permanentItemId ? null : missionId,
          worksheetId: b.worksheetId,
          procedureId: b.procedureId,
          permanentItemId: b.permanentItemId,
          ...lineage,
          name: b.name,
          mimeType: b.mimeType,
          size: b.size,
          objectKey: `${cabinetId}/pieces/${randomToken()}`,
          uploadedBy: userId,
        },
      });
    });
    return {
      id: doc.id,
      upload: await this.storage.uploadUrl(doc.objectKey, doc.mimeType, doc.size),
    };
  }

  async complete(id: string) {
    const job = await this.db.tenant(async (tx) => {
      const doc = await this.access(tx, id, 'document.write');
      const { count } = await tx.document.updateMany({
        where: { id, status: 'EN_ATTENTE' },
        data: { status: 'ANALYSE' },
      });
      if (!count) throw conflict('DEJA_ENVOYEE', 'Cette pièce a déjà été envoyée');
      return this.jobs.create(tx, 'document.scan', { documentId: id }, doc.missionId);
    });
    await this.jobs.dispatch(job.id);
    return { jobId: job.id };
  }

  private async check(id: string) {
    const doc = await this.db.tenant((tx) => tx.document.findUniqueOrThrow({ where: { id } }));
    const reject = async (reason: string) => {
      await this.storage.remove(doc.objectKey).catch(() => undefined);
      await this.db.tenant((tx) =>
        tx.document.update({ where: { id }, data: { status: 'REJETEE', deletedReason: reason } }),
      );
      return { status: 'REJETEE', reason };
    };
    const data = await this.storage.get(doc.objectKey).catch(() => null);
    if (!data) return reject("Le fichier n'a pas été reçu");
    if (data.length !== doc.size || !matchesType(data, doc.mimeType))
      return reject('Le contenu ne correspond pas au type de fichier annoncé');
    const verdict = await scan(data).catch(() => {
      throw new JobError(
        "Antivirus indisponible : la pièce reste bloquée jusqu'à une nouvelle analyse",
      );
    });
    if (verdict && !verdict.clean) return reject('Fichier refusé par l’antivirus');
    await this.db.tenant((tx) =>
      tx.document.update({ where: { id }, data: { status: 'DISPONIBLE', sha256: sha256(data) } }),
    );
    return { status: 'DISPONIBLE', antivirus: !!verdict };
  }

  /** Lien de 15 minutes au plus ; chaque génération est inscrite dans la piste d'audit AVANT d'être remise. */
  async link(id: string, inline: boolean) {
    const doc = await this.db.tenant(async (tx) => {
      const d = await this.access(tx, id, 'mission.read');
      if (d.status !== 'DISPONIBLE' || d.deletedAt)
        throw conflict('INDISPONIBLE', "Cette pièce n'est pas disponible");
      await auditEvent(
        tx,
        inline ? 'piece.apercu' : 'piece.telechargement',
        { type: 'documents', id, missionId: d.missionId ?? d.viaMission },
        { nom: d.name, version: d.version },
      );
      return d;
    });
    const preview =
      inline && (doc.mimeType === 'application/pdf' || doc.mimeType.startsWith('image/'));
    return { url: await this.storage.downloadUrl(doc.objectKey, doc.name, doc.mimeType, preview) };
  }
  async remove(id: string, reason: string) {
    await this.db.tenant(async (tx) => {
      const doc = await this.access(tx, id, 'document.delete');
      if (
        doc.worksheetId &&
        (await tx.visa.count({ where: { worksheetId: doc.worksheetId, revokedAt: null } }))
      )
        throw conflict(
          'FEUILLE_VISEE',
          'Feuille déjà visée : demandez sa réouverture pour retirer une pièce',
        );
      await tx.document.update({
        where: { id },
        data: { deletedAt: new Date(), deletedReason: reason },
      });
    });
  }
  list(missionId: string) {
    return this.db.tenant(async (tx) => {
      const { mission } = await missionAccess(tx, missionId);
      const docs = await tx.document.findMany({
        where: { OR: [{ missionId }, { missionId: null, entityId: mission.entityId }] },
        orderBy: { createdAt: 'desc' },
      });
      const names = await userNames(
        tx,
        docs.map((d) => d.uploadedBy),
      );
      return docs.map(({ objectKey: _key, ...d }) => ({
        ...d,
        uploadedByName: names[d.uploadedBy],
      }));
    });
  }
}

@ApiTags('Pièces')
@Controller()
class DocumentsController {
  constructor(
    private readonly s: DocumentsService,
    private readonly storage: Storage,
  ) {}
  @Get('missions/:id/documents') list(@Id() id: string) {
    return this.s.list(id);
  }
  @Post('missions/:id/documents') @DocBody(uploadSchema) create(
    @Id() id: string,
    @ZBody(uploadSchema) b: z.infer<typeof uploadSchema>,
  ) {
    return this.s.create(id, b);
  }
  @Post('documents/:id/complete') @HttpCode(202) complete(@Id() id: string) {
    return this.s.complete(id);
  }
  @Post('documents/:id/link') @WhenExpired() @HttpCode(200) link(
    @Id() id: string,
    @Query('inline') inline?: string,
  ) {
    return this.s.link(id, inline === '1');
  }
  @Delete('documents/:id') @HttpCode(204) @DocBody(reasonSchema) remove(
    @Id() id: string,
    @ZBody(reasonSchema) b: z.infer<typeof reasonSchema>,
  ) {
    return this.s.remove(id, b.reason);
  }

  // Liens signés du mode local (PC sans MinIO). Absents dès que MinIO est configuré.
  @Put('files/:token') @HttpCode(204) @Public() async put(
    @Param('token') token: string,
    @Req() req: Request,
  ) {
    const t = this.token(token, 'put');
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of req as AsyncIterable<Buffer>) {
      size += c.length;
      if (size > t.size!) throw badRequest('TAILLE', 'Le fichier dépasse la taille annoncée');
      chunks.push(c);
    }
    await this.storage.put(t.key, Buffer.concat(chunks), t.mime);
  }
  @Get('files/:token') @Public() async get(@Param('token') token: string, @Res() res: Response) {
    const t = this.token(token, 'get');
    const data = await this.storage.get(t.key).catch(() => {
      throw new NotFoundException();
    });
    res.type(t.mime).setHeader('Content-Disposition', t.disposition!);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(data);
  }
  private token(token: string, op: 'put' | 'get') {
    const t = this.storage.local ? readToken<LocalToken>(token) : null;
    if (!t || t.op !== op) throw new NotFoundException();
    return t;
  }
}
@Module({ controllers: [DocumentsController], providers: [DocumentsService] })
export class DocumentsModule {}
