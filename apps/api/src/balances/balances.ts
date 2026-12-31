import {
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import {
  abs,
  balanceMappingSchema,
  balancePeriod,
  computeLeadLine,
  guessMapping,
  leadCommentSchema,
  lineCycleSchema,
  mergeBalances,
  parseCsv,
  readBalance,
  totalOf,
  type ColumnMapping,
} from '@audit/shared';
import type { BalanceLine, Prisma } from '@prisma/client';
import ExcelJS from 'exceljs';
import type { Response } from 'express';
import type { z } from 'zod';
import { actor } from '../core/context';
import { sha256 } from '../core/crypto';
import { auditEvent, Db, type Tx } from '../core/db';
import { badRequest, DocBody, Id, ZBody } from '../core/http';
import { JobError, Jobs } from '../core/jobs';
import { Storage } from '../core/storage';
import { missionAccess } from '../missions/access';
import { ReferenceService } from '../reference/reference';
import { leadWorkbook } from '../reports/excel';
import { leadHtml, PdfService } from '../reports/pdf';

const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
const MAX_ROWS = 50_000;
type Period = z.infer<typeof balancePeriod>;
interface UploadedFileData {
  buffer: Buffer;
  originalname: string;
}
interface ImportPayload {
  key: string;
  fileName: string;
  period: Period;
  mapping: ColumnMapping;
}

const cell = (v: ExcelJS.CellValue): unknown => {
  if (v === null || v === undefined) return '';
  if (typeof v !== 'object') return v;
  if ('result' in v) return cell(v.result as ExcelJS.CellValue);
  if ('richText' in v) return v.richText.map((r) => r.text).join('');
  if ('text' in v) return String(v.text);
  return String(v);
};
/** Lit un .xlsx (première feuille) ou un CSV en UTF-8, sinon en Windows-1252. */
export async function readRows(data: Buffer): Promise<unknown[][]> {
  if (data.subarray(0, 2).toString() === 'PK') {
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(data as unknown as ArrayBuffer);
    const sheet = book.worksheets[0];
    const rows: unknown[][] = [];
    if (sheet && sheet.rowCount > MAX_ROWS)
      throw badRequest('TROP_DE_LIGNES', `Fichier limité à ${MAX_ROWS} lignes`);
    sheet?.eachRow((r) => rows.push((r.values as ExcelJS.CellValue[]).slice(1).map(cell)));
    return rows;
  }
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    text = new TextDecoder('windows-1252').decode(data);
  }
  if (text.includes('\0'))
    throw badRequest('FORMAT', 'Format non reconnu : fichier .xlsx ou .csv attendu');
  const rows = parseCsv(text);
  if (rows.length > MAX_ROWS)
    throw badRequest('TROP_DE_LIGNES', `Fichier limité à ${MAX_ROWS} lignes`);
  return rows;
}
const signature = (header: unknown[]) =>
  sha256(JSON.stringify(header.map((h) => String(h).trim().toLowerCase())));

@Injectable()
export class BalancesService {
  constructor(
    private readonly db: Db,
    private readonly jobs: Jobs,
    private readonly storage: Storage,
    private readonly reference: ReferenceService,
  ) {
    jobs.register('balance.import', (p: ImportPayload, job) => this.import(p, job.missionId!));
  }

  /** Étape 1 : aperçu et correspondance proposée (mémorisée par le cabinet, sinon devinée). */
  async preview(missionId: string, file: UploadedFileData) {
    await this.db.tenant((tx) => missionAccess(tx, missionId, 'balance.import'));
    const rows = await readRows(file.buffer).catch((e: unknown) => {
      throw e instanceof BadRequestException
        ? e
        : badRequest('FORMAT', 'Fichier illisible : .xlsx ou .csv attendu');
    });
    const header = (rows[0] ?? []).map(String);
    if (header.length < 3)
      throw badRequest(
        'FORMAT',
        'Au moins trois colonnes sont attendues : compte, intitulé, montants',
      );
    const saved = await this.db.tenant((tx) =>
      tx.balanceMapping.findUnique({
        where: {
          cabinetId_signature: { cabinetId: actor().cabinetId, signature: signature(header) },
        },
      }),
    );
    const key = `${actor().cabinetId}/imports/${missionId}/${sha256(file.buffer)}`;
    await this.storage.put(key, file.buffer, 'application/octet-stream');
    return {
      fileKey: sha256(file.buffer),
      header,
      sample: rows.slice(1, 6).map((r) => r.map(String)),
      rowCount: rows.length - 1,
      mapping: (saved?.mapping as unknown as ColumnMapping) ?? guessMapping(header),
      remembered: !!saved,
    };
  }

  /** Étape 2 : import en tâche de fond. */
  async start(
    missionId: string,
    period: Period,
    fileKey: string,
    fileName: string,
    mapping: ColumnMapping,
  ) {
    if (!/^[0-9a-f]{64}$/.test(fileKey)) throw badRequest('FICHIER', 'Fichier inconnu');
    const payload: ImportPayload = {
      key: `${actor().cabinetId}/imports/${missionId}/${fileKey}`,
      fileName: fileName.slice(0, 200),
      period,
      mapping,
    };
    const job = await this.db.tenant(async (tx) => {
      await missionAccess(tx, missionId, 'balance.import');
      return this.jobs.create(
        tx,
        'balance.import',
        payload as unknown as Prisma.InputJsonValue,
        missionId,
      );
    });
    await this.jobs.dispatch(job.id);
    return { jobId: job.id };
  }

  private async import(p: ImportPayload, missionId: string): Promise<Prisma.InputJsonValue> {
    const rows = await readRows(await this.storage.get(p.key));
    const cabinetId = actor().cabinetId;
    return this.db
      .tenant(async (tx) => {
        const known = (await tx.chartAccount.findMany({ select: { number: true } })).map(
          (a) => a.number,
        );
        const report = readBalance(rows as unknown[][], p.mapping, { knownAccounts: known });
        const issues = report.issues.slice(0, 200) as unknown as Prisma.InputJsonValue;
        const summary = {
          lines: report.lines.length,
          totalDebit: report.totalDebit.toString(),
          totalCredit: report.totalCredit.toString(),
          balanced: report.balanced,
        };
        if (report.issues.some((i) => i.level === 'error'))
          return { imported: false, issues, ...summary };

        const mapper = await this.reference.mapper(tx);
        const previous = await tx.balance.findFirst({
          where: { missionId, period: p.period, isCurrent: true },
          include: { lines: true },
        });
        const manual = new Map(
          previous?.lines.filter((l) => l.manualCycle).map((l) => [l.account, l.cycleCode]),
        );
        const comparison = previous ? this.compare(previous.lines, report.lines) : null;
        const last = await tx.balance.aggregate({
          where: { missionId, period: p.period },
          _max: { version: true },
        });
        await tx.balance.updateMany({
          where: { missionId, period: p.period, isCurrent: true },
          data: { isCurrent: false },
        });
        const balance = await tx.balance.create({
          data: {
            cabinetId,
            missionId,
            period: p.period,
            version: (last._max.version ?? 0) + 1,
            fileName: p.fileName,
            totalDebit: report.totalDebit,
            totalCredit: report.totalCredit,
            issues,
            comparison: comparison ?? undefined,
            createdBy: actor().userId,
          },
        });
        // Les corrections manuelles de rattachement survivent à un réimport.
        const lines = report.lines.map((l) => ({
          ...l,
          cabinetId,
          balanceId: balance.id,
          cycleCode: manual.get(l.account) ?? mapper.map(l.account),
          manualCycle: manual.has(l.account),
        }));
        for (let i = 0; i < lines.length; i += 1000)
          await tx.balanceLine.createMany({ data: lines.slice(i, i + 1000) });
        const sig = signature(rows[0] ?? []);
        const mapping = p.mapping as unknown as Prisma.InputJsonValue;
        await tx.balanceMapping.upsert({
          where: { cabinetId_signature: { cabinetId, signature: sig } },
          create: { cabinetId, signature: sig, mapping },
          update: { mapping },
        });
        return {
          imported: true,
          balanceId: balance.id,
          version: balance.version,
          unmapped: lines.filter((l) => !l.cycleCode).length,
          issues,
          comparison,
          ...summary,
        };
      })
      .catch((e: unknown) => {
        if (e instanceof Error && e.message.includes('MISSION_CLOTUREE'))
          throw new JobError('Mission clôturée : lecture seule');
        throw e;
      });
  }
  private compare(old: BalanceLine[], next: { account: string; debit: bigint; credit: bigint }[]) {
    const before = new Map(old.map((l) => [l.account, l.debit - l.credit]));
    const after = new Map(next.map((l) => [l.account, l.debit - l.credit]));
    return {
      added: [...after.keys()].filter((a) => !before.has(a)),
      removed: [...before.keys()].filter((a) => !after.has(a)),
      changed: [...after]
        .filter(([a, v]) => before.has(a) && before.get(a) !== v)
        .map(([account, v]) => ({
          account,
          before: before.get(account)!.toString(),
          after: v.toString(),
        })),
    };
  }

  list(missionId: string) {
    return this.db.tenant(async (tx) => {
      await missionAccess(tx, missionId);
      return tx.balance.findMany({
        where: { missionId },
        orderBy: [{ period: 'asc' }, { version: 'desc' }],
        include: { _count: { select: { lines: true } } },
      });
    });
  }
  lines(missionId: string, period: Period) {
    return this.db.tenant(async (tx) => {
      await missionAccess(tx, missionId);
      return tx.balanceLine.findMany({
        where: { balance: { missionId, period, isCurrent: true } },
        orderBy: { account: 'asc' },
      });
    });
  }
  /** Correction manuelle : appliquée au même compte en N et en N-1 pour que la comparaison reste juste. */
  async setCycle(lineId: string, cycleCode: string) {
    await this.db.tenant(async (tx) => {
      const line = await tx.balanceLine.findUnique({
        where: { id: lineId },
        include: { balance: true },
      });
      if (!line) throw new NotFoundException();
      await missionAccess(tx, line.balance.missionId, 'balance.import');
      await tx.balanceLine.updateMany({
        where: {
          account: line.account,
          balance: { missionId: line.balance.missionId, isCurrent: true },
        },
        data: { cycleCode, manualCycle: true },
      });
    });
  }

  // --- Feuilles maîtresses
  async leadData(tx: Tx, missionId: string) {
    const { mission } = await missionAccess(tx, missionId);
    const all = await tx.balanceLine.findMany({
      where: { balance: { missionId, isCurrent: true } },
      include: { balance: { select: { period: true } } },
    });
    const period = (p: Period) =>
      all
        .filter((l) => l.balance.period === p)
        .map((l) => ({ account: l.account, label: l.label, balance: l.debit - l.credit }));
    const cycleOf = new Map(all.map((l) => [l.account, l.cycleCode]));
    for (const l of all.filter((x) => x.balance.period === 'N'))
      cycleOf.set(l.account, l.cycleCode);
    const thresholds = {
      amount: mission.planningMateriality,
      basisPoints: BigInt(mission.variationPercent) * 100n,
    };
    const lines = mergeBalances(period('N'), period('N1')).map((l) => ({
      ...computeLeadLine(l, thresholds),
      cycleCode: cycleOf.get(l.account) ?? null,
    }));
    const cycles = await tx.auditCycle.findMany({ orderBy: { position: 'asc' } });
    const comments = await tx.leadComment.findMany({ where: { missionId } });
    const groups = cycles.map((c) => {
      const own = lines.filter((l) => l.cycleCode === c.code);
      return {
        code: c.code,
        label: c.label,
        lines: own,
        total: totalOf(own),
        significant: own.filter((l) => l.significant).length,
        comments: comments.filter((x) => x.cycleCode === c.code),
      };
    });
    const unmapped = lines.filter((l) => !l.cycleCode);
    const total = totalOf(lines);
    const cyclesTotal = totalOf(lines.filter((l) => l.cycleCode));
    return {
      mission,
      groups,
      unmapped,
      /** Bouclage : tous les comptes rattachés, et total des cycles égal à celui de la balance (nul : débit = crédit). */
      control: {
        total,
        cyclesTotal,
        ok:
          unmapped.length === 0 &&
          cyclesTotal.current === total.current &&
          cyclesTotal.previous === total.previous &&
          abs(total.current) + abs(total.previous) === 0n,
      },
      hasCurrent: all.some((l) => l.balance.period === 'N'),
      hasPrevious: all.some((l) => l.balance.period === 'N1'),
    };
  }
  lead(missionId: string) {
    return this.db.tenant(async (tx) => {
      const { mission, ...rest } = await this.leadData(tx, missionId);
      return {
        ...rest,
        thresholds: { amount: mission.planningMateriality, percent: mission.variationPercent },
      };
    });
  }
  comment(missionId: string, cycleCode: string, b: z.infer<typeof leadCommentSchema>) {
    return this.db.tenant(async (tx) => {
      await missionAccess(tx, missionId, 'worksheet.write');
      if (!(await tx.auditCycle.findUnique({ where: { code: cycleCode } })))
        throw new NotFoundException();
      if (
        b.worksheetId &&
        !(await tx.worksheet.findFirst({ where: { id: b.worksheetId, missionId } }))
      )
        throw new NotFoundException();
      const data = {
        text: b.text,
        worksheetId: b.worksheetId ?? null,
        updatedBy: actor().userId,
        updatedAt: new Date(),
      };
      return tx.leadComment.upsert({
        where: { missionId_cycleCode_account: { missionId, cycleCode, account: b.account } },
        create: { cabinetId: actor().cabinetId, missionId, cycleCode, account: b.account, ...data },
        update: data,
      });
    });
  }
  exportData(missionId: string, format: string) {
    return this.db.tenant(async (tx) => {
      await missionAccess(tx, missionId, 'mission.export');
      const data = await this.leadData(tx, missionId);
      await auditEvent(
        tx,
        'export.feuilles_maitresses',
        { type: 'missions', id: missionId, missionId },
        { format },
      );
      return data;
    });
  }
}

@ApiTags('Balances et feuilles maîtresses')
@Controller()
class BalancesController {
  constructor(
    private readonly s: BalancesService,
    private readonly pdf: PdfService,
  ) {}
  @Post('missions/:id/balances/preview')
  @HttpCode(200)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMPORT_BYTES, files: 1 } }))
  preview(@Id() id: string, @UploadedFile() file?: UploadedFileData) {
    if (!file) throw badRequest('FICHIER', 'Choisissez un fichier');
    return this.s.preview(id, file);
  }
  @Post('missions/:id/balances/:period/import')
  @HttpCode(202)
  @DocBody(balanceMappingSchema)
  start(
    @Id() id: string,
    @Param('period') period: string,
    @Query('file') file: string,
    @Query('name') name: string,
    @ZBody(balanceMappingSchema) b: ColumnMapping,
  ) {
    return this.s.start(id, this.period(period), String(file), String(name ?? 'balance'), b);
  }
  @Get('missions/:id/balances') list(@Id() id: string) {
    return this.s.list(id);
  }
  @Get('missions/:id/balances/:period/lines') lines(
    @Id() id: string,
    @Param('period') period: string,
  ) {
    return this.s.lines(id, this.period(period));
  }
  @Patch('balance-lines/:id') @HttpCode(204) @DocBody(lineCycleSchema) cycle(
    @Id() id: string,
    @ZBody(lineCycleSchema) b: z.infer<typeof lineCycleSchema>,
  ) {
    return this.s.setCycle(id, b.cycleCode);
  }
  @Get('missions/:id/lead-sheets') lead(@Id() id: string) {
    return this.s.lead(id);
  }
  @Put('missions/:id/lead-sheets/:cycle/comment')
  @DocBody(leadCommentSchema)
  comment(
    @Id() id: string,
    @Param('cycle') cycle: string,
    @ZBody(leadCommentSchema) b: z.infer<typeof leadCommentSchema>,
  ) {
    return this.s.comment(id, cycle, b);
  }
  @Get('missions/:id/lead-sheets/export') async export(
    @Id() id: string,
    @Query('format') format: string,
    @Res() res: Response,
  ) {
    const pdf = format === 'pdf';
    const data = await this.s.exportData(id, pdf ? 'pdf' : 'xlsx');
    const body = pdf ? await this.pdf.render(leadHtml(data)) : await leadWorkbook(data);
    res.type(
      pdf ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="feuilles-maitresses-${data.mission.fiscalYear}.${pdf ? 'pdf' : 'xlsx'}"`,
    );
    res.send(body);
  }
  private period(p: string): Period {
    const r = balancePeriod.safeParse(p);
    if (!r.success) throw new NotFoundException();
    return r.data;
  }
}
@Module({
  controllers: [BalancesController],
  providers: [BalancesService],
  exports: [BalancesService],
})
export class BalancesModule {}
