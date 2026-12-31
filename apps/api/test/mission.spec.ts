import type { NestExpressApplication } from '@nestjs/platform-express';
import ExcelJS from 'exceljs';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { sha256 } from '../src/core/crypto';
import type { Jobs } from '../src/core/jobs';
import {
  asCabinet,
  client,
  createApp,
  createCabinet,
  createMission,
  owner,
  raw,
  type Client,
} from './helpers';

const data = (f: string) => readFileSync(path.join(__dirname, '../../../data', f));
const PDF = Buffer.from('%PDF-1.4\n%test\n%%EOF');

describe('parcours complet d’une mission', () => {
  let app: NestExpressApplication;
  let jobs: Jobs;
  let a: Awaited<ReturnType<typeof createCabinet>>;
  let b: Awaited<ReturnType<typeof createCabinet>>;
  let m: Awaited<ReturnType<typeof createMission>>;
  let partner: Client, manager: Client, junior: Client;
  let sheetId: string;
  let documentId: string;

  const importBalance = async (period: string, file: Buffer, name: string) => {
    const p = await request(app.getHttpServer())
      .post(`/api/v1/missions/${m.missionId}/balances/preview`)
      .set('x-requested-with', 'audit')
      .set('Cookie', a.junior.cookie)
      .attach('file', file, name)
      .expect(200);
    const { jobId } = (
      await junior
        .post(
          `/missions/${m.missionId}/balances/${period}/import?file=${p.body.fileKey}&name=${name}`,
          p.body.mapping,
        )
        .expect(202)
    ).body;
    await jobs.idle();
    return { preview: p.body, job: (await junior.get(`/jobs/${jobId}`).expect(200)).body };
  };
  const finish = async (id: string) => {
    const s = (await junior.get(`/worksheets/${id}`).expect(200)).body;
    for (const p of s.procedures)
      await junior
        .patch(`/procedures/${p.id}`, { status: 'FAIT', comment: 'Contrôlé', reference: '' })
        .expect(204);
  };
  const upload = async (body: object, content: Buffer) => {
    const c = (await junior.post(`/missions/${m.missionId}/documents`, body).expect(201)).body;
    await request(app.getHttpServer())
      .put(c.upload.url)
      .set(c.upload.headers)
      .send(content)
      .expect(204);
    await junior.post(`/documents/${c.id}/complete`).expect(202);
    await jobs.idle();
    return c.id as string;
  };

  beforeAll(async () => {
    const x = await createApp();
    ({ app, jobs } = x);
    a = await createCabinet(x.db, 'Alpha');
    b = await createCabinet(x.db, 'Beta');
    m = await createMission(app, a);
    [partner, manager, junior] = [
      client(app, a.partner),
      client(app, a.manager),
      client(app, a.junior),
    ];
  });
  afterAll(async () => {
    await app.close();
    await raw.$disconnect();
  });

  it('crée le dossier A1 à A13 et cache la mission hors équipe et hors cabinet', async () => {
    const d = (await junior.get(`/missions/${m.missionId}`).expect(200)).body;
    expect(d.cycles).toHaveLength(13);
    expect(d.cycles.every((c: { worksheets: unknown[] }) => c.worksheets.length === 1)).toBe(true);
    sheetId = d.cycles[9].worksheets[0].id;
    await client(app, a.outsider).get(`/missions/${m.missionId}`).expect(404);
    await client(app, b.partner).get(`/missions/${m.missionId}`).expect(404);
    await client(app, b.partner).get(`/worksheets/${sheetId}`).expect(404);
    await client(app, b.partner)
      .put(`/missions/${m.missionId}/members`, { userId: b.partner.id, role: 'ASSOCIE' })
      .expect(404);
    expect((await client(app, a.outsider).get('/entities').expect(200)).body).toEqual([]);
  });

  it('refuse une élévation de rôle dans la mission', async () => {
    await junior
      .put(`/missions/${m.missionId}/members`, { userId: a.junior.id, role: 'ASSOCIE' })
      .expect(403);
    await manager
      .put(`/missions/${m.missionId}/members`, { userId: a.junior.id, role: 'ASSOCIE' })
      .expect(403);
  });

  it('importe les balances N et N-1, refuse une balance déséquilibrée', async () => {
    const n = await importBalance('N', data('balance_N.csv'), 'balance_N.csv');
    expect(n.job).toMatchObject({
      status: 'TERMINEE',
      result: { imported: true, lines: 35, unmapped: 0, balanced: true },
    });
    await importBalance('N1', data('balance_N-1.csv'), 'balance_N-1.csv');
    const wrong = await importBalance(
      'N',
      Buffer.from('Compte;Intitulé;Débit;Crédit\n521;Banque;100;0\n401;Fournisseurs;0;90'),
      'faux.csv',
    );
    expect(wrong.job.result).toMatchObject({ imported: false, balanced: false });
    expect((await junior.get(`/missions/${m.missionId}/balances`)).body).toHaveLength(2);
  });

  it('calcule les écarts et boucle avec la balance', async () => {
    const lead = (await junior.get(`/missions/${m.missionId}/lead-sheets`).expect(200)).body;
    expect(lead.control).toMatchObject({ ok: true, total: { current: '0', previous: '0' } });
    // Vérification indépendante du calcul de l'application, sur tous les comptes.
    const read = (f: string) =>
      new Map(
        data(f)
          .toString()
          .trim()
          .split(/\r?\n/)
          .slice(1)
          .map((l) => {
            const c = l.split(';');
            return [c[0]!, Number(c[2]) - Number(c[3])];
          }),
      );
    const [n, p] = [read('balance_N.csv'), read('balance_N-1.csv')];
    const lines = lead.groups.flatMap((g: { lines: object[] }) => g.lines) as {
      account: string;
      variation: string;
      significant: boolean;
    }[];
    expect(lines).toHaveLength(35);
    for (const l of lines) {
      const [x, y] = [n.get(l.account) ?? 0, p.get(l.account) ?? 0];
      expect(Number(l.variation)).toBe(x - y);
      expect(l.significant).toBe(
        Math.abs(x - y) >= 3_500_000 && (y === 0 || Math.abs(x - y) / Math.abs(y) >= 0.1),
      );
    }
  });

  it('conserve la correction manuelle après un réimport et compare les versions', async () => {
    const lines = (await junior.get(`/missions/${m.missionId}/balances/N/lines`)).body as {
      id: string;
      account: string;
      cycleCode: string;
    }[];
    await junior
      .patch(`/balance-lines/${lines.find((l) => l.account === '631000')!.id}`, {
        cycleCode: 'A10',
      })
      .expect(204);
    const changed = data('balance_N.csv')
      .toString()
      .replace('521100;Banque;16540000;0', '521100;Banque;16540001;0')
      .replace('401100;Fournisseurs;0;23400000', '401100;Fournisseurs;0;23400001');
    const r = await importBalance('N', Buffer.from(changed), 'v2.csv');
    expect(r.preview.remembered).toBe(true);
    expect(r.job.result.version).toBe(2);
    expect(r.job.result.comparison.changed).toHaveLength(2);
    const after = (await junior.get(`/missions/${m.missionId}/balances/N/lines`))
      .body as typeof lines;
    expect(after.find((l) => l.account === '631000')!.cycleCode).toBe('A10');
  });

  it('exporte les feuilles maîtresses en Excel avec formules et en PDF', async () => {
    const get = (f: string) =>
      request(app.getHttpServer())
        .get(`/api/v1/missions/${m.missionId}/lead-sheets/export?format=${f}`)
        .set('Cookie', a.manager.cookie)
        .buffer(true)
        .parse((res, cb) => {
          const c: Buffer[] = [];
          res.on('data', (d: Buffer) => c.push(d));
          res.on('end', () => cb(null, Buffer.concat(c)));
        });
    const book = new ExcelJS.Workbook();
    await book.xlsx.load((await get('xlsx').expect(200)).body);
    expect(book.getWorksheet('A10')!.getCell('E4').formula).toBe('C4-D4');
    expect((await get('pdf').expect(200)).body.subarray(0, 5).toString()).toBe('%PDF-');
    await junior.get(`/missions/${m.missionId}/lead-sheets/export?format=pdf`).expect(403);
  });

  it('lit un .xlsx et un CSV Windows-1252', async () => {
    const book = new ExcelJS.Workbook();
    book.addWorksheet('B').addRows([
      ['Compte', 'Intitulé', 'Débit', 'Crédit'],
      [521100, 'Banque', 1500, 0],
      ['401100', 'Fournisseurs', 0, 1500],
    ]);
    const preview = (file: Buffer, name: string) =>
      request(app.getHttpServer())
        .post(`/api/v1/missions/${m.missionId}/balances/preview`)
        .set('x-requested-with', 'audit')
        .set('Cookie', a.junior.cookie)
        .attach('file', file, name);
    expect(
      (await preview(Buffer.from(await book.xlsx.writeBuffer()), 'b.xlsx').expect(200)).body,
    ).toMatchObject({ rowCount: 2, mapping: { account: 0, debit: 2 } });
    expect(
      (
        await preview(
          Buffer.from('Compte;Intitul\u00e9;D\u00e9bit;Cr\u00e9dit\n521;Banque;1;1', 'latin1'),
          'l.csv',
        ).expect(200)
      ).body.header[1],
    ).toBe('Intitulé');
    await preview(Buffer.from([0, 1, 2, 3]), 'x.csv').expect(400);
  });

  it('détecte les conflits d’enregistrement', async () => {
    const text = { blocks: [{ type: 'p', text: 'Constat' }] };
    await junior
      .put(`/worksheets/${sheetId}`, {
        version: 1,
        objectives: 'Vérifier',
        findings: text,
        conclusion: text,
      })
      .expect(200);
    expect(
      (
        await manager
          .put(`/worksheets/${sheetId}`, {
            version: 1,
            objectives: 'x',
            findings: text,
            conclusion: text,
          })
          .expect(409)
      ).body.code,
    ).toBe('CONFLIT_VERSION');
  });

  it('reçoit une pièce, contrôle son contenu et la sert par lien signé journalisé', async () => {
    documentId = await upload(
      { name: 'relevé.pdf', mimeType: 'application/pdf', size: PDF.length, worksheetId: sheetId },
      PDF,
    );
    const link = (await junior.post(`/documents/${documentId}/link`).expect(200)).body
      .url as string;
    const file = await request(app.getHttpServer()).get(link).expect(200);
    expect(sha256(file.body)).toBe(sha256(PDF));
    await request(app.getHttpServer())
      .get(`${link.slice(0, -3)}abc`)
      .expect(404);
    await client(app, b.partner).post(`/documents/${documentId}/link`).expect(404);
    const logs = (
      await partner.get(`/audit?action=piece.telechargement&missionId=${m.missionId}`).expect(200)
    ).body;
    expect(logs.rows[0]).toMatchObject({ objectId: documentId, userId: a.junior.id });
    // Un programme renommé en .pdf est rejeté.
    const fake = Buffer.from('MZ programme');
    const bad = await upload(
      { name: 'faux.pdf', mimeType: 'application/pdf', size: fake.length, worksheetId: sheetId },
      fake,
    );
    await junior.post(`/documents/${bad}/link`).expect(409);
    await junior
      .post(`/missions/${m.missionId}/documents`, {
        name: 'a.exe',
        mimeType: 'application/pdf',
        size: 5,
        worksheetId: sheetId,
      })
      .expect(400);
  });

  it('gère versions et pièces du dossier permanent', async () => {
    const item = (
      await junior
        .post(`/missions/${m.missionId}/permanent`, {
          section: 'STATUTS',
          title: 'Statuts',
          validUntil: '2020-01-01',
        })
        .expect(201)
    ).body;
    await upload(
      {
        name: 'statuts.pdf',
        mimeType: 'application/pdf',
        size: PDF.length,
        permanentItemId: item.id,
      },
      PDF,
    );
    await junior
      .put(`/missions/${m.missionId}/permanent/${item.id}`, {
        section: 'STATUTS',
        title: 'Statuts à jour',
      })
      .expect(200);
    await junior
      .put(`/missions/${m.missionId}/permanent/${item.id}`, { section: 'STATUTS', title: 'x' })
      .expect(409);
    const list = (await junior.get(`/missions/${m.missionId}/permanent`)).body;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ version: 2, expiry: null, history: [{ version: 1 }] });
    expect(list[0].history[0].documents).toHaveLength(1);
  });

  it('suit le circuit de visas dans l’ordre, bloque sur les notes et verrouille en base', async () => {
    expect((await junior.post(`/worksheets/${sheetId}/visas`).expect(409)).body.code).toBe(
      'DILIGENCES_RESTANTES',
    );
    await finish(sheetId);
    await manager.post(`/worksheets/${sheetId}/visas`).expect(403);
    await junior.post(`/worksheets/${sheetId}/visas`).expect(201);
    const sheet = (await junior.get(`/worksheets/${sheetId}`)).body;
    expect(sheet.visas[0].intact).toBe(true);
    expect(
      (
        await junior
          .patch(`/procedures/${sheet.procedures[0].id}`, {
            status: 'FAIT',
            comment: 'modifié',
            reference: '',
          })
          .expect(409)
      ).body.code,
    ).toBe('FEUILLE_VISEE');
    const note = (
      await manager
        .post('/notes', {
          worksheetId: sheetId,
          assigneeId: a.junior.id,
          text: 'Justifier le suspens',
        })
        .expect(201)
    ).body;
    await manager.post(`/worksheets/${sheetId}/visas`).expect(201);
    expect((await partner.post(`/worksheets/${sheetId}/visas`).expect(409)).body.code).toBe(
      'NOTES_OUVERTES',
    );
    await junior.post(`/notes/${note.id}/replies`, { text: 'Pièce ajoutée' }).expect(201);
    expect((await junior.get(`/missions/${m.missionId}/notes?mine=1`)).body[0].status).toBe(
      'REPONDU',
    );
    await junior.post(`/notes/${note.id}/close`).expect(403);
    await manager.post(`/notes/${note.id}/close`).expect(204);
    expect((await partner.post(`/worksheets/${sheetId}/visas`).expect(201)).body.locked).toBe(true);

    // Même en SQL direct avec le compte de l'application, la feuille verrouillée ne bouge pas.
    await expect(
      asCabinet(a.cabinetId, (tx) =>
        tx.worksheet.update({ where: { id: sheetId }, data: { title: 'x' } }),
      ),
    ).rejects.toThrow(/FEUILLE_VERROUILLEE/);
    await expect(
      asCabinet(a.cabinetId, (tx) =>
        tx.procedure.updateMany({ where: { worksheetId: sheetId }, data: { comment: 'x' } }),
      ),
    ).rejects.toThrow(/FEUILLE_VERROUILLEE/);
    await expect(
      asCabinet(a.cabinetId, async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.purge', 'on', true)`;
        await tx.worksheet.delete({ where: { id: sheetId } });
      }),
    ).rejects.toThrow();

    await junior.post(`/worksheets/${sheetId}/reopen`, { reason: 'Erreur constatée' }).expect(403);
    await partner.post(`/worksheets/${sheetId}/reopen`, { reason: 'court' }).expect(400);
    await partner
      .post(`/worksheets/${sheetId}/reopen`, { reason: 'Nouvelle pièce reçue du client' })
      .expect(204);
    const reopened = (await junior.get(`/worksheets/${sheetId}`)).body;
    expect(reopened.locked).toBe(false);
    expect(
      reopened.visas.every(
        (v: { revokedReason: string }) => v.revokedReason === 'Nouvelle pièce reçue du client',
      ),
    ).toBe(true);
  });

  it('cumule les anomalies par rapport aux seuils', async () => {
    for (const amount of ['4000000', '2000000', '100000'])
      await junior
        .post('/anomalies', {
          worksheetId: sheetId,
          description: `Écart ${amount}`,
          amount,
          effect: 'RESULTAT',
          corrected: false,
        })
        .expect(201);
    const s = (await partner.get(`/missions/${m.missionId}/synthesis`).expect(200)).body;
    expect(s).toMatchObject({ cumulative: '6000000', exceeds: true });
    expect(s.missingVisas).toHaveLength(13);
  });

  it('piste d’audit : complète, en ajout seul, et toute altération est détectée', async () => {
    for (const sql of [
      `UPDATE audit_log SET action = 'x.y'`,
      'DELETE FROM audit_log',
      'TRUNCATE audit_log',
      `INSERT INTO audit_log (seq, at, action, object_type, prev_hash, hash) VALUES (1, now(), 'a', 'b', '', '')`,
      'SELECT * FROM audit_chain_heads',
      `SELECT audit_append('a.b','x',null,null,null,null)`,
    ])
      await expect(asCabinet(a.cabinetId, (tx) => tx.$executeRawUnsafe(sql))).rejects.toThrow(
        /permission denied/,
      );
    const o = owner();
    // Le propriétaire des tables lui-même ne touche aucune ligne : aucune politique RLS n'autorise UPDATE ni DELETE.
    expect(await o.$executeRawUnsafe('DELETE FROM audit_log')).toBe(0);
    await o.$executeRawUnsafe('ALTER TABLE audit_log NO FORCE ROW LEVEL SECURITY');
    // RLS levée, le trigger refuse encore.
    await expect(o.$executeRawUnsafe('DELETE FROM audit_log')).rejects.toThrow(/ajout seul/);
    await expect(o.$executeRawUnsafe(`UPDATE audit_log SET action = 'x.y'`)).rejects.toThrow(
      /ajout seul/,
    );
    await expect(o.$executeRawUnsafe('TRUNCATE audit_log')).rejects.toThrow(/ajout seul/);
    expect((await partner.get('/audit/verify').expect(200)).body).toMatchObject({ ok: true });
    // Même un propriétaire de la base qui désactiverait le trigger serait trahi par la chaîne.
    await o.$executeRawUnsafe('ALTER TABLE audit_log DISABLE TRIGGER audit_append_only');
    const [row] = await o.$queryRaw<
      { action: string }[]
    >`SELECT action FROM audit_log WHERE cabinet_id = ${a.cabinetId}::uuid AND seq = 5`;
    await o.$executeRaw`UPDATE audit_log SET action = 'x.y' WHERE cabinet_id = ${a.cabinetId}::uuid AND seq = 5`;
    expect((await partner.get('/audit/verify')).body).toMatchObject({ ok: false, brokenSeq: '5' });
    await o.$executeRaw`UPDATE audit_log SET action = ${row!.action} WHERE cabinet_id = ${a.cabinetId}::uuid AND seq = 5`;
    await o.$executeRawUnsafe('ALTER TABLE audit_log FORCE ROW LEVEL SECURITY');
    await o.$executeRawUnsafe('ALTER TABLE audit_log ENABLE TRIGGER audit_append_only');
    await o.$disconnect();
    expect((await partner.get('/audit/verify')).body.ok).toBe(true);
    // L'administrateur voit les événements, pas le contenu des dossiers.
    const seen = (await client(app, a.admin).get(`/audit?missionId=${m.missionId}`).expect(200))
      .body.rows as { before: unknown; after: unknown }[];
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((r) => r.before === null && r.after === null)).toBe(true);
    expect((await client(app, b.partner).get(`/audit?missionId=${m.missionId}`)).body.total).toBe(
      0,
    );
  });

  it('clôture seulement une mission entièrement visée, puis lecture seule', async () => {
    expect((await partner.post(`/missions/${m.missionId}/close`).expect(409)).body.details).toEqual(
      ['13 feuille(s) sans visa final'],
    );
    const d = (await junior.get(`/missions/${m.missionId}`)).body;
    for (const c of d.cycles) {
      const id = c.worksheets[0].id;
      await finish(id);
      for (const who of [junior, manager, partner])
        await who.post(`/worksheets/${id}/visas`).expect(201);
    }
    await manager.post(`/missions/${m.missionId}/close`).expect(403);
    const closed = (await partner.post(`/missions/${m.missionId}/close`).expect(200)).body;
    expect(closed.purgeAfter.slice(0, 10)).toBe('2036-12-31');
    await partner
      .post(`/worksheets/${sheetId}/reopen`, { reason: 'Tentative après clôture' })
      .expect(409);
    await expect(
      asCabinet(a.cabinetId, (tx) =>
        tx.anomaly.updateMany({ where: { missionId: m.missionId }, data: { corrected: true } }),
      ),
    ).rejects.toThrow(/FEUILLE_VERROUILLEE|MISSION_CLOTUREE/);
    await expect(
      asCabinet(a.cabinetId, (tx) =>
        tx.leadComment.create({
          data: {
            cabinetId: a.cabinetId,
            missionId: m.missionId,
            cycleCode: 'A2',
            text: 'x',
            updatedBy: a.partner.id,
          },
        }),
      ),
    ).rejects.toThrow(/MISSION_CLOTUREE/);
    await partner.post(`/missions/${m.missionId}/purge`).expect(409);
  });

  it('exporte le dossier complet en ZIP avec manifeste', async () => {
    const { jobId } = (await partner.post(`/missions/${m.missionId}/export`).expect(202)).body;
    await jobs.idle();
    const job = (await partner.get(`/jobs/${jobId}`)).body;
    expect(job).toMatchObject({ status: 'TERMINEE', error: null });
    const url = (await partner.post(`/jobs/${jobId}/link`).expect(200)).body.url;
    const zip = (
      await request(app.getHttpServer())
        .get(url)
        .buffer(true)
        .parse((res, cb) => {
          const c: Buffer[] = [];
          res.on('data', (x: Buffer) => c.push(x));
          res.on('end', () => cb(null, Buffer.concat(c)));
        })
        .expect(200)
    ).body as Buffer;
    expect(sha256(zip)).toBe(job.result.sha256);
    const names = zip.toString('utf8');
    for (const f of [
      'INDEX.html',
      'SHA256SUMS.txt',
      'relevé.pdf',
      'statuts.pdf',
      'Historique des visas.xlsx',
      'Balance 2026.xlsx',
      'Balance 2025.xlsx',
      'Synthèse.pdf',
    ])
      expect(names).toContain(f);
    await client(app, b.partner).post(`/jobs/${jobId}/link`).expect(404);
  });

  it('reporte l’exercice N vers N+1 une seule fois', async () => {
    const anomalies = (await partner.get(`/missions/${m.missionId}/synthesis`)).body.anomalies as {
      id: string;
    }[];
    const run = async () => {
      const { jobId } = (
        await partner
          .post(`/missions/${m.missionId}/roll-forward`, {
            noteIds: [],
            anomalyIds: [anomalies[0]!.id],
          })
          .expect(202)
      ).body;
      await jobs.idle();
      return (await partner.get(`/jobs/${jobId}`)).body;
    };
    const first = await run();
    expect(first.result).toMatchObject({
      fiscalYear: 2027,
      worksheets: 13,
      balanceLines: 35,
      members: 3,
      anomalies: 1,
    });
    const next = (await partner.get(`/missions/${first.result.missionId}`).expect(200)).body;
    expect(next).toMatchObject({
      progress: 0,
      status: 'EN_COURS',
      startsOn: '2027-01-01T00:00:00.000Z',
    });
    const lead = (await partner.get(`/missions/${first.result.missionId}/lead-sheets`)).body;
    expect(lead).toMatchObject({ hasCurrent: false, hasPrevious: true });
    expect((await partner.get(`/missions/${first.result.missionId}/permanent`)).body).toHaveLength(
      1,
    );
    expect((await run()).result).toMatchObject({
      already: true,
      missionId: first.result.missionId,
    });
  });

  it('purge après l’échéance en gardant la trace', async () => {
    await asCabinet(a.cabinetId, (tx) =>
      tx.mission.update({
        where: { id: m.missionId },
        data: { purgeAfter: new Date('2020-01-01') },
      }),
    );
    await manager.post(`/missions/${m.missionId}/purge`).expect(403);
    await partner.post(`/missions/${m.missionId}/purge`).expect(204);
    expect(
      await asCabinet(a.cabinetId, (tx) =>
        tx.worksheet.count({ where: { missionId: m.missionId } }),
      ),
    ).toBe(0);
    expect((await partner.get(`/audit?action=mission.purge`)).body.total).toBe(1);
    expect((await partner.get('/audit/verify')).body.ok).toBe(true);
  });
});
