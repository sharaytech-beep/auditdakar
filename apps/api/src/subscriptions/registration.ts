import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import {
  CABINET_DOCUMENT_KINDS,
  CABINET_DOCUMENT_LABELS,
  type CabinetDocumentKind,
  type registrationSchema,
} from '@audit/shared';
import type { Cabinet } from '@prisma/client';
import type { z } from 'zod';
import { config } from '../core/config';
import { actor } from '../core/context';
import { randomToken } from '../core/crypto';
import { Db, type Tx } from '../core/db';
import { badRequest, conflict } from '../core/http';
import { Storage } from '../core/storage';
import { matchesType, scan } from '../documents/scan';
import { Notices } from './notices';

export const MAX_DOCUMENT = 5 * 1024 * 1024;
const EDITABLE = ['DOSSIER', 'COMPLEMENT'];
const REQUIRED: [keyof Cabinet, string][] = [
  ['orderNumber', "numéro d'inscription à l'Ordre"],
  ['taxId', 'numéro fiscal (NINEA)'],
  ['tradeRegister', 'numéro du registre du commerce (RCCM)'],
  ['address', 'adresse'],
  ['phone', 'téléphone'],
  ['signatoryName', 'associé signataire'],
  ['planId', 'formule'],
];

/** Dossier qu'un cabinet inscrit complète avant d'être analysé par la plateforme. */
@Injectable()
export class RegistrationService {
  constructor(
    private readonly db: Db,
    private readonly storage: Storage,
    private readonly notices: Notices,
  ) {}

  get() {
    return this.db.tenant(async (tx) => {
      const c = await tx.cabinet.findUniqueOrThrow({
        where: { id: actor().cabinetId },
        include: { documents: true },
      });
      return {
        status: c.status,
        name: c.name,
        orderNumber: c.orderNumber,
        taxId: c.taxId,
        tradeRegister: c.tradeRegister,
        address: c.address,
        phone: c.phone,
        signatoryName: c.signatoryName,
        planId: c.planId,
        reviewMessage: c.reviewMessage,
        submittedAt: c.submittedAt,
        documents: c.documents.map(({ kind, name, size }) => ({ kind, name, size })),
        missing: this.missing(c, c.documents),
      };
    });
  }
  async save(data: z.infer<typeof registrationSchema>) {
    await this.db.tenant(async (tx) => {
      await this.editable(tx);
      if (data.planId && !(await tx.plan.count({ where: { id: data.planId, published: true } })))
        throw badRequest('FORMULE', "Cette formule n'est plus proposée");
      await tx.cabinet.update({ where: { id: actor().cabinetId }, data });
    });
  }
  async upload(kind: CabinetDocumentKind, name: string, data: Buffer) {
    await this.db.tenant((tx) => this.editable(tx));
    const mimeType = ['application/pdf', 'image/png', 'image/jpeg'].find((m) =>
      matchesType(data, m),
    );
    if (!mimeType) throw badRequest('TYPE', 'Document attendu : PDF, PNG ou JPEG');
    const verdict = await scan(data).catch((e: Error) => {
      new Logger('Antivirus').error(e.message);
      throw new ServiceUnavailableException({
        code: 'ANTIVIRUS',
        message: 'Antivirus indisponible, réessayez dans un instant',
      });
    });
    if (verdict && !verdict.clean) throw badRequest('VIRUS', "Fichier refusé par l'antivirus");
    const { cabinetId, userId } = actor();
    const objectKey = `${cabinetId}/inscription/${randomToken()}`;
    await this.storage.put(objectKey, data, mimeType);
    const values = { name, mimeType, size: data.length, objectKey, uploadedBy: userId };
    const previous = await this.db.tenant(async (tx) => {
      await this.editable(tx);
      const where = { cabinetId_kind: { cabinetId, kind } };
      const before = await tx.cabinetDocument.findUnique({ where });
      await tx.cabinetDocument.upsert({
        where,
        create: { cabinetId, kind, ...values },
        update: { ...values, createdAt: new Date() },
      });
      return before?.objectKey;
    });
    if (previous) await this.storage.remove(previous);
  }
  async submit() {
    const c = await this.db.tenant(async (tx) => {
      await this.editable(tx);
      const where = { id: actor().cabinetId };
      const c = await tx.cabinet.findUniqueOrThrow({ where, include: { documents: true } });
      const missing = this.missing(c, c.documents);
      if (missing.length)
        throw badRequest('DOSSIER_INCOMPLET', `Il manque encore : ${missing.join(', ')}`);
      return tx.cabinet.update({
        where,
        data: { status: 'EN_ANALYSE', submittedAt: new Date() },
      });
    });
    await this.notices.toPlatform(
      `Cabinet à analyser : ${c.name}`,
      `Le cabinet ${c.name} (numéro à l'Ordre : ${c.orderNumber}) a envoyé son dossier.\n\nVérifiez ses pièces, puis activez son compte, demandez un complément ou refusez :\n${config().WEB_URL}/plateforme`,
    );
  }

  private missing(c: Cabinet, documents: { kind: string }[]) {
    return [
      ...REQUIRED.filter(([k]) => !c[k]).map(([, label]) => label),
      ...CABINET_DOCUMENT_KINDS.filter((k) => !documents.some((d) => d.kind === k)).map(
        (k) => CABINET_DOCUMENT_LABELS[k],
      ),
    ];
  }
  /** Verrouille la ligne : deux envois en même temps ne peuvent pas se croiser. */
  private async editable(tx: Tx) {
    const [c] = await tx.$queryRaw<{ status: string }[]>`
      SELECT status FROM cabinets WHERE id = ${actor().cabinetId}::uuid FOR UPDATE`;
    if (!c || !EDITABLE.includes(c.status))
      throw conflict('DOSSIER_ENVOYE', 'Votre dossier est déjà envoyé : il ne peut plus changer');
  }
}
