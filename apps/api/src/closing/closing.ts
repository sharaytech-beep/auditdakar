import {
  Controller,
  Get,
  HttpCode,
  Injectable,
  Module,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  formatAmount,
  PERMANENT_SECTIONS,
  rollForwardSchema,
  ROLE_LABELS,
  type MissionRole,
  type RichText,
} from '@audit/shared';
import type { Prisma } from '@prisma/client';
import archiver from 'archiver';
import { z } from 'zod';
import { BalancesModule, BalancesService } from '../balances/balances';
import { actor } from '../core/context';
import { sha256 } from '../core/crypto';
import { auditEvent, Db, type Tx } from '../core/db';
import { Can, conflict, DocBody, forbidden, Id, WhenExpired, ZBody } from '../core/http';
import { quotaReached } from '../subscriptions/quota';
import { JobError, Jobs } from '../core/jobs';
import { Storage } from '../core/storage';
import { missionAccess, userNames } from '../missions/access';
import { EMPTY_TEXT } from '../missions/missions';
import { verifyChain } from '../audit/audit';
import { AUDIT_COLUMNS, auditRows, leadWorkbook, tableWorkbook } from '../reports/excel';
import {
  esc,
  frDate,
  frDateTime,
  leadHtml,
  page,
  PdfService,
  richHtml,
  table,
} from '../reports/pdf';
import { SynthesisModule, SynthesisService, synthesisHtml } from '../reports/synthesis';

const PROCEDURE: Record<string, string> = {
  A_FAIRE: 'À faire',
  FAIT: 'Fait',
  NON_APPLICABLE: 'Non applicable',
  CONSTAT: 'Constat',
};
type RollForward = z.infer<typeof rollForwardSchema>;
/** Nom de fichier sûr dans une archive : ni chemin, ni caractère réservé. */
const fileName = (s: string) =>
  s
    .normalize('NFC')
    .replace(/[^\p{L}\p{N} ._-]/gu, '-')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 90) || 'sans-nom';
const nextYear = (d: Date) =>
  new Date(
    Date.UTC(
      d.getUTCFullYear() + 1,
      d.getUTCMonth(),
      d.getUTCMonth() === 1 && d.getUTCDate() === 29 ? 28 : d.getUTCDate(),
    ),
  );

@Injectable()
export class ClosingService {
  constructor(
    private readonly db: Db,
    private readonly jobs: Jobs,
    private readonly storage: Storage,
    private readonly pdf: PdfService,
    private readonly balances: BalancesService,
    private readonly synthesis: SynthesisService,
  ) {
    jobs.register('mission.export', (_p: object, job) => this.buildArchive(job.missionId!, job.id));
    jobs.register('mission.report', (p: RollForward, job) => this.rollForward(job.missionId!, p));
  }

  // --- Clôture
  private async blockers(tx: Tx, missionId: string) {
    const [unlocked, notes] = [
      await tx.worksheet.count({ where: { missionId, locked: false } }),
      await tx.reviewNote.count({ where: { missionId, status: { not: 'CLOTURE' } } }),
    ];
    const list: string[] = [];
    if (unlocked) list.push(`${unlocked} feuille(s) sans visa final`);
    if (notes) list.push(`${notes} note(s) de revue non clôturée(s)`);
    return list;
  }
  check(id: string) {
    return this.db.tenant(async (tx) => {
      await missionAccess(tx, id);
      return { blockers: await this.blockers(tx, id) };
    });
  }
  close(id: string) {
    return this.db.tenant(async (tx) => {
      const { mission } = await missionAccess(tx, id, 'mission.close');
      const blockers = await this.blockers(tx, id);
      if (blockers.length)
        throw conflict(
          'CLOTURE_IMPOSSIBLE',
          'La mission ne peut pas encore être clôturée',
          blockers,
        );
      const { retentionYears } = await tx.cabinet.findUniqueOrThrow({
        where: { id: actor().cabinetId },
      });
      const purgeAfter = new Date(
        Date.UTC(
          mission.endsOn.getUTCFullYear() + retentionYears,
          mission.endsOn.getUTCMonth(),
          mission.endsOn.getUTCDate(),
        ),
      );
      return tx.mission.update({
        where: { id },
        data: { status: 'CLOTUREE', closedAt: new Date(), closedBy: actor().userId, purgeAfter },
      });
    });
  }

  // --- Tâches
  async start(
    id: string,
    type: 'mission.export' | 'mission.report',
    payload: Prisma.InputJsonValue,
  ) {
    const job = await this.db.tenant(async (tx) => {
      const { mission } = await missionAccess(
        tx,
        id,
        type === 'mission.export' ? 'mission.export' : 'mission.rollforward',
      );
      if (type === 'mission.export')
        await auditEvent(
          tx,
          'export.dossier',
          { type: 'missions', id, missionId: id },
          { statut: mission.status },
        );
      return this.jobs.create(tx, type, payload, id);
    });
    await this.jobs.dispatch(job.id);
    return { jobId: job.id };
  }
  job(id: string) {
    return this.db.tenant(async (tx) => {
      const j = await tx.job.findFirst({ where: { id, createdBy: actor().userId } });
      if (!j) throw new NotFoundException();
      return {
        id: j.id,
        type: j.type,
        status: j.status,
        error: j.error,
        result: j.result,
        finishedAt: j.finishedAt,
      };
    });
  }
  async downloadExport(jobId: string) {
    const result = await this.db.tenant(async (tx) => {
      const j = await tx.job.findFirst({
        where: { id: jobId, type: 'mission.export', status: 'TERMINEE' },
      });
      if (!j) throw new NotFoundException();
      await missionAccess(tx, j.missionId!, 'mission.export');
      await auditEvent(tx, 'export.telechargement', {
        type: 'jobs',
        id: jobId,
        missionId: j.missionId,
      });
      return j.result as { key: string; name: string };
    });
    return {
      url: await this.storage.downloadUrl(result.key, result.name, 'application/zip', false),
    };
  }

  // --- Report N → N+1 (idempotent : une seule mission suivante par mission)
  private rollForward(missionId: string, choice: RollForward): Promise<Prisma.InputJsonValue> {
    return this.db.tenant(async (tx) => {
      const { mission } = await missionAccess(tx, missionId, 'mission.rollforward');
      await tx.$queryRaw`SELECT id FROM missions WHERE id = ${missionId}::uuid FOR UPDATE`;
      const existing = await tx.mission.findUnique({ where: { previousMissionId: missionId } });
      if (existing) return { missionId: existing.id, already: true };
      const year = mission.fiscalYear + 1;
      const mandate = await tx.mandate.findFirst({
        where: {
          entityId: mission.entityId,
          type: mission.mandate.type,
          firstYear: { lte: year },
          lastYear: { gte: year },
        },
        orderBy: { firstYear: 'desc' },
      });
      if (!mandate)
        throw new JobError(
          `Aucun mandat ne couvre l'exercice ${year} : enregistrez d'abord le nouveau mandat`,
        );
      if (await tx.mission.count({ where: { mandateId: mandate.id, fiscalYear: year } }))
        throw new JobError(`Une mission ${year} existe déjà pour ce client`);
      const full = await quotaReached(tx, 'missions');
      if (full) throw new JobError(full);
      const cabinetId = actor().cabinetId;
      const {
        materiality,
        planningMateriality,
        trivialThreshold,
        variationPercent,
        visaLevels,
        eqcrRequired,
      } = mission;
      const next = await tx.mission.create({
        data: {
          cabinetId,
          entityId: mission.entityId,
          mandateId: mandate.id,
          fiscalYear: year,
          startsOn: nextYear(mission.startsOn),
          endsOn: nextYear(mission.endsOn),
          materiality,
          planningMateriality,
          trivialThreshold,
          variationPercent,
          visaLevels,
          eqcrRequired,
          previousMissionId: missionId,
        },
      });
      const activeIds = new Set(
        (
          await tx.cabinetMember.findMany({ where: { active: true }, select: { userId: true } })
        ).map((m) => m.userId),
      );
      const members = mission.members.filter((m) => activeIds.has(m.userId));
      await tx.missionMember.createMany({
        data: members.map((m) => ({
          cabinetId,
          missionId: next.id,
          userId: m.userId,
          role: m.role,
        })),
      });

      // Structure et diligences reprises, travaux remis à zéro.
      const sheets = await tx.worksheet.findMany({
        where: { missionId },
        include: {
          procedures: { orderBy: { position: 'asc' } },
          answers: { orderBy: { position: 'asc' } },
        },
        orderBy: { createdAt: 'asc' },
      });
      const map = new Map<string, string>();
      for (const s of sheets) {
        const copy = await tx.worksheet.create({
          data: {
            cabinetId,
            missionId: next.id,
            cycleCode: s.cycleCode,
            title: s.title,
            objectives: s.objectives,
            findings: EMPTY_TEXT,
            conclusion: EMPTY_TEXT,
          },
        });
        map.set(s.id, copy.id);
        await tx.procedure.createMany({
          data: s.procedures.map((p) => ({
            cabinetId,
            worksheetId: copy.id,
            position: p.position,
            label: p.label,
          })),
        });
        await tx.questionAnswer.createMany({
          data: s.answers.map((q) => ({
            cabinetId,
            worksheetId: copy.id,
            position: q.position,
            label: q.label,
            kind: q.kind,
          })),
        });
      }
      // La balance N devient N-1.
      const balance = await tx.balance.findFirst({
        where: { missionId, period: 'N', isCurrent: true },
        include: { lines: true },
      });
      if (balance) {
        const b = await tx.balance.create({
          data: {
            cabinetId,
            missionId: next.id,
            period: 'N1',
            version: 1,
            fileName: `Reprise de ${mission.fiscalYear} — ${balance.fileName}`.slice(0, 200),
            totalDebit: balance.totalDebit,
            totalCredit: balance.totalCredit,
            issues: [],
            createdBy: actor().userId,
          },
        });
        const lines = balance.lines.map(({ id: _id, balanceId: _b, ...l }) => ({
          ...l,
          balanceId: b.id,
        }));
        for (let i = 0; i < lines.length; i += 1000)
          await tx.balanceLine.createMany({ data: lines.slice(i, i + 1000) });
      }
      const notes = await tx.reviewNote.findMany({
        where: { missionId, id: { in: choice.noteIds } },
      });
      await tx.reviewNote.createMany({
        data: notes.map((n) => ({
          cabinetId,
          missionId: next.id,
          worksheetId: map.get(n.worksheetId)!,
          authorId: actor().userId,
          assigneeId: members.some((m) => m.userId === n.assigneeId) ? n.assigneeId : null,
          text: `[Report ${mission.fiscalYear}] ${n.text}`.slice(0, 5000),
        })),
      });
      const anomalies = await tx.anomaly.findMany({
        where: { missionId, id: { in: choice.anomalyIds } },
      });
      await tx.anomaly.createMany({
        data: anomalies.map((a) => ({
          cabinetId,
          missionId: next.id,
          worksheetId: map.get(a.worksheetId)!,
          description: `[Report ${mission.fiscalYear}] ${a.description}`.slice(0, 2000),
          amount: a.amount,
          effect: a.effect,
          createdBy: actor().userId,
        })),
      });
      const report = {
        missionId: next.id,
        fiscalYear: year,
        members: members.length,
        worksheets: sheets.length,
        balanceLines: balance?.lines.length ?? 0,
        notes: notes.length,
        anomalies: anomalies.length,
      };
      await auditEvent(
        tx,
        'mission.report',
        { type: 'missions', id: next.id, missionId: next.id },
        { ...report, depuis: missionId },
      );
      return report;
    });
  }

  // --- Export ZIP structuré
  private async buildArchive(missionId: string, jobId: string): Promise<Prisma.InputJsonValue> {
    const d = await this.db.tenant(async (tx) => {
      const { mission } = await missionAccess(tx, missionId, 'mission.export');
      const sheets = await tx.worksheet.findMany({
        where: { missionId },
        orderBy: { createdAt: 'asc' },
        include: {
          procedures: { orderBy: { position: 'asc' } },
          answers: { orderBy: { position: 'asc' } },
          visas: { orderBy: { signedAt: 'asc' } },
          notes: {
            include: { replies: { orderBy: { createdAt: 'asc' } } },
            orderBy: { createdAt: 'asc' },
          },
        },
      });
      const documents = await tx.document.findMany({
        where: {
          OR: [{ missionId }, { missionId: null, entityId: mission.entityId }],
          status: 'DISPONIBLE',
          deletedAt: null,
        },
        orderBy: { createdAt: 'asc' },
      });
      const permanent = await tx.permanentItem.findMany({
        where: { entityId: mission.entityId },
        orderBy: [{ section: 'asc' }, { title: 'asc' }, { version: 'desc' }],
      });
      const logs = await tx.auditLog.findMany({ where: { missionId }, orderBy: { id: 'asc' } });
      const names = await userNames(tx, [
        ...logs.map((l) => l.userId),
        ...sheets.flatMap((s) => [
          ...s.visas.map((v) => v.userId),
          ...s.notes.flatMap((n) => [n.authorId, ...n.replies.map((r) => r.authorId)]),
        ]),
      ]);
      return {
        mission,
        sheets,
        documents,
        permanent,
        logs,
        names,
        chain: await verifyChain(tx),
        lead: await this.balances.leadData(tx, missionId),
        synthesis: await this.synthesis.build(tx, missionId),
        balances: await tx.balance.findMany({
          where: { missionId, isCurrent: true },
          include: { lines: { orderBy: { account: 'asc' } } },
        }),
        cabinet: await tx.cabinet.findUniqueOrThrow({ where: { id: actor().cabinetId } }),
      };
    });
    const { mission, names } = d;
    const subtitle = `${d.cabinet.name} — ${mission.entity.name} — exercice ${mission.fiscalYear}`;
    const zip = archiver('zip', { zlib: { level: 6 } });
    const chunks: Buffer[] = [];
    zip.on('data', (c: Buffer) => chunks.push(c));
    const done = new Promise<void>((resolve, reject) => zip.on('end', resolve).on('error', reject));
    const manifest: { path: string; hash: string }[] = [];
    const used = new Set<string>();
    const add = (path: string, data: Buffer) => {
      let unique = path;
      for (let i = 2; used.has(unique.toLowerCase()); i++)
        unique = path.replace(/(\.[^./]+)?$/, ` (${i})$1`);
      used.add(unique.toLowerCase());
      manifest.push({ path: unique, hash: sha256(data) });
      zip.append(data, { name: unique });
    };
    const cycle = (code: string) =>
      `02 Dossier annuel/${code} ${fileName(d.lead.groups.find((g) => g.code === code)?.label ?? '')}`;

    add(
      '00 Synthèse/Synthèse.pdf',
      await this.pdf.render(synthesisHtml(d.synthesis, d.cabinet.name)),
    );
    add(
      '01 Dossier permanent/Sommaire.pdf',
      await this.pdf.render(
        page(
          'Dossier permanent',
          subtitle,
          table(
            ['Section', 'Titre', 'Version', 'Date', 'Valable jusqu’au'],
            d.permanent.map((p) => [
              PERMANENT_SECTIONS[p.section as keyof typeof PERMANENT_SECTIONS],
              p.title,
              `${p.version}${p.isCurrent ? '' : ' (ancienne)'}`,
              frDate(p.documentDate),
              frDate(p.validUntil),
            ]),
          ),
        ),
      ),
    );
    for (const s of d.sheets) {
      const visas = s.visas.map((v) => [
        ROLE_LABELS[v.role as MissionRole],
        names[v.userId] ?? '',
        frDateTime(v.signedAt),
        v.revokedAt ? `Annulé : ${v.revokedReason}` : 'Actif',
        v.contentHash.slice(0, 16),
      ]);
      add(
        `${cycle(s.cycleCode)}/${fileName(s.title)}.pdf`,
        await this.pdf.render(
          page(
            `${s.cycleCode} — ${s.title}`,
            subtitle,
            `
        <h2>Objectifs</h2><p>${esc(s.objectives) || '—'}</p><h2>Diligences</h2>${table(
          ['Diligence', 'Statut', 'Commentaire', 'Référence'],
          s.procedures.map((p) => [
            p.label,
            PROCEDURE[p.status] ?? p.status,
            p.comment,
            p.reference,
          ]),
        )}
        <h2>Questionnaire</h2>${table(
          ['Question', 'Réponse', 'Commentaire'],
          s.answers.map((q) => [q.label, q.answer ?? '—', q.comment]),
        )}
        <h2>Constats</h2>${richHtml(s.findings as unknown as RichText)}<h2>Conclusion</h2>${richHtml(s.conclusion as unknown as RichText)}
        <h2>Notes de revue</h2>${table(
          ['Auteur', 'Note', 'Réponses', 'Statut'],
          s.notes.map((n) => [
            names[n.authorId] ?? '',
            n.text,
            n.replies.map((r) => `${names[r.authorId] ?? ''} : ${r.text}`).join(' | '),
            n.status,
          ]),
        )}
        <h2>Visas</h2>${table(['Niveau', 'Signataire', 'Date', 'État', 'Empreinte'], visas)}`,
          ),
        ),
      );
    }
    add('03 Feuilles maîtresses/Feuilles maîtresses.xlsx', await leadWorkbook(d.lead));
    add('03 Feuilles maîtresses/Feuilles maîtresses.pdf', await this.pdf.render(leadHtml(d.lead)));
    for (const b of d.balances)
      add(
        `03 Feuilles maîtresses/Balance ${b.period === 'N' ? mission.fiscalYear : mission.fiscalYear - 1}.xlsx`,
        await tableWorkbook(
          'Balance',
          ['Compte', 'Intitulé', 'Débit', 'Crédit', 'Cycle'],
          b.lines.map((l) => [l.account, l.label, l.debit, l.credit, l.cycleCode ?? '']),
        ),
      );
    for (const doc of d.documents) {
      const data = await this.storage.get(doc.objectKey);
      if (sha256(data) !== doc.sha256)
        throw new JobError(
          `La pièce « ${doc.name} » ne correspond plus à son empreinte : export arrêté`,
        );
      const sheet = d.sheets.find((s) => s.id === doc.worksheetId);
      add(
        `${sheet ? `${cycle(sheet.cycleCode)}/Pièces` : '01 Dossier permanent/Pièces'}/${doc.version > 1 ? `v${doc.version} ` : ''}${fileName(doc.name)}`,
        data,
      );
    }
    const allVisas = d.sheets.flatMap((s) =>
      s.visas.map((v) => [
        s.cycleCode,
        s.title,
        ROLE_LABELS[v.role as MissionRole],
        names[v.userId] ?? '',
        frDateTime(v.signedAt),
        v.revokedAt ? `Annulé le ${frDateTime(v.revokedAt)} : ${v.revokedReason}` : 'Actif',
        v.contentHash,
      ]),
    );
    add(
      '04 Visas et piste d’audit/Historique des visas.xlsx',
      await tableWorkbook(
        'Visas',
        ['Cycle', 'Feuille', 'Niveau', 'Signataire', 'Date', 'État', 'Empreinte'],
        allVisas,
      ),
    );
    add(
      "04 Visas et piste d’audit/Piste d'audit.xlsx",
      await tableWorkbook("Piste d'audit", AUDIT_COLUMNS, auditRows(d.logs, names)),
    );
    add(
      '04 Visas et piste d’audit/Vérification.pdf',
      await this.pdf.render(
        page(
          "Intégrité de la piste d'audit",
          subtitle,
          `<p>Vérifiée le ${frDateTime(new Date())} (heure de Dakar) sur tout le journal du cabinet.</p><p><b>${d.chain.ok ? 'Chaîne d’empreintes intacte.' : `RUPTURE à la ligne ${d.chain.brokenSeq} : ${esc(d.chain.reason)}`}</b></p><p>${d.logs.length} événements concernent cette mission.</p>`,
        ),
      ),
    );
    const links = manifest
      .map(
        (m) =>
          `<li><a href="${m.path.split('/').map(encodeURIComponent).join('/')}">${esc(m.path)}</a></li>`,
      )
      .join('');
    add(
      'INDEX.html',
      Buffer.from(
        page(
          `Dossier ${mission.fiscalYear} — ${mission.entity.name}`,
          `${d.cabinet.name} — cumul des anomalies : ${formatAmount(d.synthesis.cumulative)} FCFA`,
          `<ul>${links}</ul>`,
        ),
      ),
    );
    zip.append(manifest.map((m) => `${m.hash}  ${m.path}`).join('\n') + '\n', {
      name: 'SHA256SUMS.txt',
    });
    await zip.finalize();
    await done;
    const data = Buffer.concat(chunks);
    const key = `${actor().cabinetId}/exports/${jobId}.zip`;
    await this.storage.put(key, data, 'application/zip');
    return {
      key,
      name: `${fileName(mission.entity.name)} ${mission.fiscalYear}.zip`,
      files: manifest.length,
      size: data.length,
      sha256: sha256(data),
    };
  }

  // --- Conservation
  retention() {
    return this.db.tenant((tx) =>
      tx.mission.findMany({
        where: { status: 'CLOTUREE', purgeAfter: { lt: new Date() } },
        select: {
          id: true,
          fiscalYear: true,
          purgeAfter: true,
          entity: { select: { name: true } },
        },
      }),
    );
  }
  /** Purge confirmée par l'associé après l'échéance : contenu et pièces supprimés, trace conservée. */
  async purge(id: string) {
    const keys = await this.db.tenant(async (tx) => {
      const { mission, role } = await missionAccess(tx, id);
      if (role !== 'ASSOCIE')
        throw forbidden("La purge revient à l'associé signataire de la mission");
      if (mission.status !== 'CLOTUREE' || !mission.purgeAfter || mission.purgeAfter > new Date())
        throw conflict(
          'CONSERVATION',
          'La durée de conservation de cette mission n’est pas écoulée',
        );
      await tx.$executeRaw`SELECT set_config('app.purge', 'on', true)`;
      const where = { missionId: id };
      const docs = await tx.document.findMany({ where, select: { objectKey: true } });
      const jobs = await tx.job.findMany({ where: { ...where, type: 'mission.export' } });
      await tx.document.deleteMany({ where });
      await tx.noteReply.deleteMany({ where: { note: where } });
      await tx.reviewNote.deleteMany({ where });
      await tx.leadComment.deleteMany({ where });
      await tx.anomaly.deleteMany({ where });
      await tx.balance.deleteMany({ where });
      await tx.$executeRaw`SELECT purge_visas(${id}::uuid)`;
      await tx.worksheet.deleteMany({ where });
      await tx.job.deleteMany({ where });
      await tx.mission.update({ where: { id }, data: { status: 'PURGEE' } });
      await auditEvent(
        tx,
        'mission.purge',
        { type: 'missions', id, missionId: id },
        { pieces: docs.length },
      );
      return [
        ...docs.map((x) => x.objectKey),
        ...jobs
          .map((j) => (j.result as { key?: string } | null)?.key)
          .filter((k): k is string => !!k),
      ];
    });
    for (const k of keys) await this.storage.remove(k);
  }
}

@ApiTags('Clôture, report et export')
@Controller()
class ClosingController {
  constructor(private readonly s: ClosingService) {}
  @Get('missions/:id/closing') check(@Id() id: string) {
    return this.s.check(id);
  }
  @Post('missions/:id/close') @HttpCode(200) close(@Id() id: string) {
    return this.s.close(id);
  }
  @Post('missions/:id/export') @WhenExpired() @HttpCode(202) export(@Id() id: string) {
    return this.s.start(id, 'mission.export', {});
  }
  @Post('missions/:id/roll-forward') @HttpCode(202) @DocBody(rollForwardSchema) roll(
    @Id() id: string,
    @ZBody(rollForwardSchema) b: RollForward,
  ) {
    return this.s.start(id, 'mission.report', b);
  }
  @Get('jobs/:id') job(@Id() id: string) {
    return this.s.job(id);
  }
  @Post('jobs/:id/link') @WhenExpired() @HttpCode(200) link(@Id() id: string) {
    return this.s.downloadExport(id);
  }
  @Get('retention') @Can('missions.readAll') retention() {
    return this.s.retention();
  }
  @Post('missions/:id/purge') @HttpCode(204) purge(@Id() id: string) {
    return this.s.purge(id);
  }
}
@Module({
  imports: [BalancesModule, SynthesisModule],
  controllers: [ClosingController],
  providers: [ClosingService],
})
export class ClosingModule {}
