import type { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { asCabinet, createApp, createCabinet, createMission, owner, raw } from './helpers';

/** Tables sans données de cabinet : référentiel, comptes (accès réservé à la connexion) et technique. */
const WITHOUT_CABINET = [
  'chart_accounts',
  'audit_cycles',
  'cycle_account_rules',
  'workpaper_templates',
  'plans',
  'platform_settings',
  'audit_chain_heads',
  '_prisma_migrations',
];
const AUTH_ONLY = ['users', 'sessions', 'login_codes', 'backup_codes', 'known_devices'];

describe('isolation des cabinets', () => {
  let app: NestExpressApplication;
  let a: Awaited<ReturnType<typeof createCabinet>>;
  let b: Awaited<ReturnType<typeof createCabinet>>;
  const db = owner();
  let tables: string[];

  beforeAll(async () => {
    const x = await createApp();
    app = x.app;
    a = await createCabinet(x.db, 'IsoA');
    b = await createCabinet(x.db, 'IsoB');
    const { missionId, entityId } = await createMission(app, a);
    // Au moins une ligne dans CHAQUE table métier du cabinet A.
    await asCabinet(a.cabinetId, async (tx) => {
      const cabinetId = a.cabinetId;
      const u = a.junior.id;
      const s = await tx.worksheet.findFirstOrThrow({ where: { missionId } });
      const base = { cabinetId, missionId };
      const w = { cabinetId, worksheetId: s.id };
      await tx.invitation.create({
        data: {
          cabinetId,
          email: 'i@iso.test',
          role: 'AUDITEUR',
          tokenHash: randomUUID(),
          expiresAt: new Date(),
        },
      });
      await tx.cabinetCycleRule.create({ data: { cabinetId, prefix: '58', cycleCode: 'A12' } });
      await tx.cabinetTemplate.create({
        data: {
          cabinetId,
          cycleCode: 'A2',
          title: 'T',
          objectives: '',
          procedures: [],
          questions: [],
        },
      });
      await tx.permanentItem.create({
        data: {
          cabinetId,
          entityId,
          lineageId: randomUUID(),
          section: 'AUTRES',
          title: 'x',
          createdBy: u,
        },
      });
      await tx.crossRef.create({ data: { ...w, targetAccount: '521' } });
      await tx.anomaly.create({
        data: {
          ...base,
          worksheetId: s.id,
          description: 'x',
          amount: 1n,
          effect: 'RESULTAT',
          createdBy: u,
        },
      });
      const bal = await tx.balance.create({
        data: {
          ...base,
          period: 'N',
          version: 1,
          fileName: 'x',
          totalDebit: 1n,
          totalCredit: 1n,
          issues: [],
          createdBy: u,
        },
      });
      await tx.balanceLine.create({
        data: { cabinetId, balanceId: bal.id, account: '521', label: 'x', debit: 1n, credit: 0n },
      });
      await tx.balanceMapping.create({ data: { cabinetId, signature: 'x', mapping: {} } });
      await tx.leadComment.create({ data: { ...base, cycleCode: 'A2', text: 'x', updatedBy: u } });
      await tx.document.create({
        data: {
          ...base,
          entityId,
          worksheetId: s.id,
          lineageId: randomUUID(),
          name: 'x',
          mimeType: 'x',
          size: 1,
          objectKey: randomUUID(),
          uploadedBy: u,
        },
      });
      const n = await tx.reviewNote.create({
        data: { ...base, worksheetId: s.id, authorId: u, text: 'x' },
      });
      await tx.noteReply.create({ data: { cabinetId, noteId: n.id, authorId: u, text: 'x' } });
      await tx.visa.create({
        data: {
          ...base,
          worksheetId: s.id,
          level: 0,
          role: 'AUDITEUR',
          userId: u,
          contentHash: 'x',
        },
      });
      await tx.cabinetDocument.create({
        data: {
          cabinetId,
          kind: 'ORDRE',
          name: 'x',
          mimeType: 'x',
          size: 1,
          objectKey: 'x',
          uploadedBy: u,
        },
      });
      await tx.payment.create({
        data: {
          cabinetId,
          planId: 'ESSENTIEL',
          months: 1,
          amount: 1n,
          method: 'WAVE',
          reference: 'x',
          declaredBy: u,
        },
      });
      await tx.job.create({ data: { ...base, type: 'x', payload: {}, createdBy: u } });
    });
    tables = (
      await db.$queryRaw<
        { t: string }[]
      >`SELECT table_name t FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`
    )
      .map((r) => r.t)
      .filter((t) => !WITHOUT_CABINET.includes(t));
  });
  afterAll(async () => {
    await app.close();
    await db.$disconnect();
    await raw.$disconnect();
  });

  it('toute table hors liste connue a une politique RLS active et forcée', async () => {
    const rows = await db.$queryRaw<{ t: string; ok: boolean }[]>`
      SELECT c.relname t, (c.relrowsecurity AND c.relforcerowsecurity AND EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname)) ok
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r'`;
    expect(rows.filter((r) => tables.includes(r.t) && !r.ok)).toEqual([]);
    expect(tables.length).toBeGreaterThan(25);
  });

  it("le compte de l'application n'a aucun privilège dangereux", async () => {
    const [r] = await db.$queryRaw<
      { ok: boolean }[]
    >`SELECT NOT (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole) ok FROM pg_roles WHERE rolname = 'app_user'`;
    expect(r!.ok).toBe(true);
    const owned = await db.$queryRaw<
      unknown[]
    >`SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tableowner = 'app_user'`;
    expect(owned).toHaveLength(0);
    await expect(raw.$executeRawUnsafe('CREATE TABLE intrus (id int)')).rejects.toThrow(
      /permission denied/,
    );
    for (const t of [
      'chart_accounts',
      'audit_cycles',
      'cycle_account_rules',
      'workpaper_templates',
    ])
      await expect(raw.$executeRawUnsafe(`DELETE FROM ${t}`)).rejects.toThrow(/permission denied/);
  });

  it('chaque table : B ne lit, ne modifie, ne supprime et n’insère rien chez A', async () => {
    const count = (sql: string) => (tx: { $queryRawUnsafe: (s: string) => Promise<unknown> }) =>
      tx.$queryRawUnsafe(sql) as Promise<{ n: number }[]>;
    for (const t of tables.filter((x) => !AUTH_ONLY.includes(x))) {
      const key = t === 'cabinets' ? 'id' : 'cabinet_id';
      const filter = `${key} = '${a.cabinetId}'::uuid`;
      const [own] = await asCabinet(
        a.cabinetId,
        count(`SELECT count(*)::int n FROM ${t} WHERE ${filter}`),
      );
      expect({ t, vide: own!.n === 0 }).toEqual({ t, vide: false });
      const [seen] = await asCabinet(
        b.cabinetId,
        count(`SELECT count(*)::int n FROM ${t} WHERE ${filter}`),
      );
      expect({ t, vues: seen!.n }).toEqual({ t, vues: 0 });
      const [none] = await raw.$queryRawUnsafe<{ n: number }[]>(`SELECT count(*)::int n FROM ${t}`);
      expect({ t, sansContexte: none!.n }).toEqual({ t, sansContexte: 0 });
      for (const sql of [
        `UPDATE ${t} SET ${key} = ${key} WHERE ${filter}`,
        `DELETE FROM ${t} WHERE ${filter}`,
      ]) {
        const touched = await asCabinet(b.cabinetId, (tx) => tx.$executeRawUnsafe(sql)).catch(
          (e: Error) => (/permission denied/.test(e.message) ? 0 : Promise.reject(e)),
        );
        expect({ t, touched }).toEqual({ t, touched: 0 });
      }
      // Copie d'une ligne de A, insérée depuis le contexte de B avec le cabinet de A.
      const [row] = await asCabinet(a.cabinetId, (tx) =>
        tx.$queryRawUnsafe<{ j: string }[]>(
          `SELECT to_jsonb(x)::text j FROM ${t} x WHERE ${filter} LIMIT 1`,
        ),
      );
      const copy = JSON.stringify({
        ...(JSON.parse(row!.j) as object),
        ...(t === 'audit_log' ? {} : t === 'cabinets' ? {} : { id: randomUUID() }),
      });
      await expect(
        asCabinet(b.cabinetId, (tx) =>
          tx.$executeRawUnsafe(
            `INSERT INTO ${t} SELECT * FROM jsonb_populate_record(NULL::${t}, $1::jsonb)`,
            copy,
          ),
        ),
      ).rejects.toThrow(/row-level security|permission denied/);
    }
  });

  it('les comptes et sessions restent invisibles hors de la connexion', async () => {
    for (const t of AUTH_ONLY.filter((x) => x !== 'users')) {
      const [r] = await asCabinet(a.cabinetId, (tx) =>
        tx.$queryRawUnsafe<{ n: number }[]>(`SELECT count(*)::int n FROM ${t}`),
      );
      expect({ t, n: r!.n }).toEqual({ t, n: 0 });
    }
    const users = await asCabinet(b.cabinetId, (tx) => tx.user.findMany({ select: { id: true } }));
    expect(users.map((u) => u.id)).not.toContain(a.partner.id);
    expect(users.length).toBe(6);
  });
});
