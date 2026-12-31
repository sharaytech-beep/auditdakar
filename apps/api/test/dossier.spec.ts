import type { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { client, createApp, createCabinet, createMission, PASSWORD, type Client } from './helpers';

describe('contenu des feuilles, synthèse et référentiel', () => {
  let app: NestExpressApplication;
  let a: Awaited<ReturnType<typeof createCabinet>>;
  let b: Awaited<ReturnType<typeof createCabinet>>;
  let missionId: string;
  let junior: Client, manager: Client, stranger: Client;
  let sheets: { id: string; title: string }[];

  beforeAll(async () => {
    const x = await createApp();
    app = x.app;
    a = await createCabinet(x.db, 'Gamma');
    b = await createCabinet(x.db, 'Delta');
    ({ missionId } = await createMission(app, a));
    junior = client(app, a.junior);
    manager = client(app, a.manager);
    stranger = client(app, b.partner);
    const m = (await junior.get(`/missions/${missionId}`).expect(200)).body;
    sheets = m.cycles.flatMap((c: { worksheets: { id: string; title: string }[] }) => c.worksheets);
  });
  afterAll(() => app.close());

  it('ajoute une feuille, une diligence et des réponses au questionnaire', async () => {
    const extra = (
      await junior
        .post(`/missions/${missionId}/worksheets`, {
          cycleCode: 'A5',
          title: 'Inventaire physique',
        })
        .expect(201)
    ).body;
    await junior
      .post(`/worksheets/${extra.id}/procedures`, { label: 'Assister au comptage' })
      .expect(201);
    await junior
      .post(`/worksheets/${extra.id}/procedures`, { label: 'Rapprocher les quantités' })
      .expect(201);
    const detail = (await junior.get(`/worksheets/${extra.id}`).expect(200)).body;
    expect(detail.procedures.map((p: { label: string }) => p.label)).toEqual([
      'Assister au comptage',
      'Rapprocher les quantités',
    ]);

    const first = (await junior.get(`/worksheets/${sheets[0]!.id}`)).body;
    const q = first.answers.find((x: { kind: string }) => x.kind === 'OUI_NON');
    await junior.patch(`/answers/${q.id}`, { answer: 'PEUT-ETRE', comment: '' }).expect(400);
    await junior.patch(`/answers/${q.id}`, { answer: 'NON', comment: 'À formaliser' }).expect(204);
    await stranger.patch(`/answers/${q.id}`, { answer: 'OUI', comment: '' }).expect(404);
    const after = (await junior.get(`/worksheets/${sheets[0]!.id}`)).body.answers;
    expect(after.find((x: { id: string }) => x.id === q.id)).toMatchObject({
      answer: 'NON',
      comment: 'À formaliser',
    });
  });

  it('gère les références croisées dans la mission seulement', async () => {
    const [from, to] = [sheets[0]!, sheets[1]!];
    const add = (body: object) => junior.post(`/worksheets/${from.id}/cross-refs`, body);
    await add({ targetWorksheetId: to.id, targetAccount: '521000' }).expect(400);
    await add({ targetWorksheetId: randomUUID() }).expect(404);
    const ref = (await add({ targetWorksheetId: to.id, label: 'Voir travaux' }).expect(201)).body;
    await add({ targetAccount: '521000' }).expect(201);
    const read = async () => (await junior.get(`/worksheets/${from.id}`)).body.crossRefs;
    expect((await read()).find((r: { id: string }) => r.id === ref.id).target.id).toBe(to.id);
    await stranger.delete(`/cross-refs/${ref.id}`).expect(404);
    await junior.delete(`/cross-refs/${ref.id}`).expect(204);
    expect(await read()).toHaveLength(1);
  });

  it('la synthèse suit les anomalies, corrigées ou non, et s’exporte', async () => {
    const worksheetId = sheets[1]!.id;
    const anomaly = {
      worksheetId,
      description: 'Dépréciation non comptabilisée',
      amount: '6000000',
      effect: 'RESULTAT',
      corrected: false,
    };
    const { id } = (await junior.post('/anomalies', anomaly).expect(201)).body;
    const synthesis = async () =>
      (await manager.get(`/missions/${missionId}/synthesis`).expect(200)).body;
    expect(await synthesis()).toMatchObject({ cumulative: '6000000', exceeds: true });
    await stranger.put(`/anomalies/${id}`, { ...anomaly, corrected: true }).expect(404);
    await junior.put(`/anomalies/${id}`, { ...anomaly, corrected: true }).expect(200);
    expect(await synthesis()).toMatchObject({ cumulative: '0', exceeds: false });

    const download = (format: string, cookie: string) =>
      request(app.getHttpServer())
        .get(`/api/v1/missions/${missionId}/synthesis/${format}`)
        .set('Cookie', cookie)
        .buffer(true)
        .parse((res, done) => {
          const parts: Buffer[] = [];
          res.on('data', (c: Buffer) => parts.push(c));
          res.on('end', () => done(null, Buffer.concat(parts)));
        });
    const pdf = await download('pdf', a.manager.cookie).expect(200);
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    const xlsx = await download('xlsx', a.manager.cookie).expect(200);
    expect((xlsx.body as Buffer).subarray(0, 2).toString()).toBe('PK');
    await download('exe', a.manager.cookie).expect(404);
    await download('pdf', a.junior.cookie).expect(403);
    await download('pdf', b.partner.cookie).expect(404);
  });

  it('le tableau de bord du cabinet reste réservé et cloisonné', async () => {
    await junior.get('/dashboard').expect(403);
    const { body } = await client(app, a.partner).get('/dashboard').expect(200);
    expect(JSON.stringify(body)).toContain(missionId);
    // Les totaux des graphiques sont ceux de la seule mission du cabinet.
    const mission = (await client(app, a.partner).get(`/missions/${missionId}`).expect(200)).body;
    const all = mission.cycles.flatMap(
      (c: { worksheets: { visas: unknown[] }[] }) => c.worksheets,
    ) as { visas: unknown[] }[];
    const sum = (values: number[]) => values.reduce((n, v) => n + v, 0);
    expect(sum(Object.values(body.sheets))).toBe(all.length);
    expect(body.visasByWeek).toHaveLength(8);
    expect(sum(body.visasByWeek.map((w: { count: number }) => w.count))).toBe(
      sum(all.map((x) => x.visas.length)),
    );
    expect(body.cycles).toHaveLength(13);
    expect(body.missions[0].cells).toHaveLength(13);
    expect(JSON.stringify((await stranger.get('/dashboard').expect(200)).body)).not.toContain(
      missionId,
    );
  });

  it('logo du cabinet : réservé à l’administrateur, image seulement, propre à chaque cabinet', async () => {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
      'base64',
    );
    const send = (cookie: string, file: Buffer) =>
      request(app.getHttpServer())
        .put('/api/v1/cabinet/logo')
        .set('x-requested-with', 'audit')
        .set('Cookie', cookie)
        .attach('file', file, 'logo.png');
    await send(a.partner.cookie, png).expect(403);
    await send(a.admin.cookie, Buffer.from('<svg onload="alert(1)"/>')).expect(400);
    await send(a.admin.cookie, png).expect(204);
    await send(a.admin.cookie, png).expect(204);
    const image = (await junior.get('/cabinet/logo').expect(200)).body.image;
    expect(image).toBe(`data:image/png;base64,${png.toString('base64')}`);
    expect((await stranger.get('/cabinet/logo').expect(200)).body.image).toBeNull();
    await manager.get(`/missions/${missionId}/synthesis/pdf`).expect(200);
    await client(app, a.admin).delete('/cabinet/logo').expect(204);
    expect((await junior.get('/cabinet/logo')).body.image).toBeNull();
  });

  it('règles de rattachement propres au cabinet', async () => {
    const partner = client(app, a.partner);
    await junior.put('/reference/rules', { prefix: '4711', cycleCode: 'A10' }).expect(403);
    await partner.put('/reference/rules', { prefix: '4711', cycleCode: 'A99' }).expect(400);
    const rule = (
      await partner.put('/reference/rules', { prefix: '4711', cycleCode: 'A10' }).expect(200)
    ).body;
    expect((await partner.get('/reference').expect(200)).body.ownRules).toHaveLength(1);
    expect((await stranger.get('/reference').expect(200)).body.ownRules).toHaveLength(0);
    await stranger.delete(`/reference/rules/${rule.id}`).expect(404);
    await partner.delete(`/reference/rules/${rule.id}`).expect(204);
    expect((await partner.get('/reference/cycles').expect(200)).body).toHaveLength(13);
  });

  it('exporte la piste d’audit, et changer de mot de passe ferme les autres sessions', async () => {
    const eqcr = client(app, a.eqcr);
    await client(app, a.partner).get('/audit/export').expect(200);
    await junior.get('/audit/export').expect(403);
    await eqcr
      .post('/auth/password', { currentPassword: 'faux', newPassword: 'Karite-Pirogue-5527' })
      .expect(400);
    await eqcr
      .post('/auth/password', { currentPassword: PASSWORD, newPassword: 'Karite-Pirogue-5527' })
      .expect((r) => expect(r.status).toBeLessThan(300));
    expect((await eqcr.get('/auth/sessions').expect(200)).body).toHaveLength(1);
    await eqcr.post('/auth/logout-all').expect((r) => expect(r.status).toBeLessThan(300));
    await eqcr.get('/auth/me').expect(401);
  });
});
