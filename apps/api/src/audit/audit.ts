import { Controller, Get, Injectable, Module, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { auditQuerySchema, can } from '@audit/shared';
import type { AuditLog, Prisma } from '@prisma/client';
import type { Response } from 'express';
import type { z } from 'zod';
import { actor } from '../core/context';
import { auditEvent, Db, type Tx } from '../core/db';
import { Can, ZQuery } from '../core/http';
import { userNames } from '../missions/access';
import { AUDIT_COLUMNS, auditRows, tableWorkbook } from '../reports/excel';

const PAGE = 50;
const EXPORT_MAX = 50_000;
type AuditQuery = z.infer<typeof auditQuerySchema>;

export async function verifyChain(tx: Tx) {
  const broken = await tx.$queryRaw<
    { broken_seq: bigint; reason: string }[]
  >`SELECT * FROM audit_verify()`;
  return {
    ok: broken.length === 0,
    brokenSeq: broken[0]?.broken_seq ?? null,
    reason: broken[0]?.reason ?? null,
  };
}

/** L'administrateur du cabinet voit qui a fait quoi, mais pas le contenu des dossiers de mission (secret professionnel). */
const redact = (rows: AuditLog[]) =>
  can(actor().role, 'missions.readAll')
    ? rows
    : rows.map((r) => (r.missionId ? { ...r, before: null, after: null } : r));

@Injectable()
export class AuditService {
  constructor(private readonly db: Db) {}
  private where(q: AuditQuery): Prisma.AuditLogWhereInput {
    const to = q.to ? new Date(new Date(`${q.to}T00:00:00Z`).getTime() + 86_400_000) : undefined;
    return {
      missionId: q.missionId,
      userId: q.userId,
      action: q.action ? { contains: q.action } : undefined,
      at: { gte: q.from ? new Date(`${q.from}T00:00:00Z`) : undefined, lt: to },
    };
  }
  search(q: AuditQuery) {
    return this.db.tenant(async (tx) => {
      const where = this.where(q);
      const [total, rows] = [
        await tx.auditLog.count({ where }),
        await tx.auditLog.findMany({
          where,
          orderBy: { id: 'desc' },
          skip: (q.page - 1) * PAGE,
          take: PAGE,
        }),
      ];
      const names = await userNames(
        tx,
        rows.map((r) => r.userId),
      );
      return {
        total,
        pageSize: PAGE,
        rows: redact(rows).map((r) => ({ ...r, userName: names[r.userId ?? ''] ?? null })),
      };
    });
  }
  verify() {
    return this.db.tenant(async (tx) => ({
      ...(await verifyChain(tx)),
      total: await tx.auditLog.count(),
    }));
  }
  export(q: AuditQuery) {
    return this.db.tenant(async (tx) => {
      const rows = await tx.auditLog.findMany({
        where: this.where(q),
        orderBy: { id: 'asc' },
        take: EXPORT_MAX,
      });
      await auditEvent(tx, 'export.piste_audit', { type: 'audit_log' }, { lignes: rows.length });
      return tableWorkbook(
        "Piste d'audit",
        AUDIT_COLUMNS,
        auditRows(
          redact(rows),
          await userNames(
            tx,
            rows.map((r) => r.userId),
          ),
        ),
      );
    });
  }
}

@ApiTags("Piste d'audit")
@Can('audit.read')
@Controller('audit')
class AuditController {
  constructor(private readonly s: AuditService) {}
  @Get() search(@ZQuery(auditQuerySchema) q: AuditQuery) {
    return this.s.search(q);
  }
  @Get('verify') verify() {
    return this.s.verify();
  }
  @Get('export') async export(@ZQuery(auditQuerySchema) q: AuditQuery, @Res() res: Response) {
    const body = await this.s.export(q);
    res
      .type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .setHeader('Content-Disposition', 'attachment; filename="piste-audit.xlsx"');
    res.send(body);
  }
}
@Module({ controllers: [AuditController], providers: [AuditService] })
export class AuditModule {}
