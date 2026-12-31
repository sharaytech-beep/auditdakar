// Contrôle d'une installation avec ses VRAIS services (PostgreSQL, Redis, MinIO, ClamAV, Chromium).
// Usage : node tests/fumee/parcours.mjs <adresse> <mot de passe du cabinet de démonstration> [relecture]
// Ne jamais lancer sur une base contenant de vraies données : il écrit dans le cabinet fictif.
import { createHash, createHmac } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { crc32 } from 'node:zlib';

const [base, password, mode] = process.argv.slice(2);
const STATE = path.resolve(import.meta.dirname, '../../.local/fumee.json');
const ok = (condition, label) => {
  if (!condition) throw new Error(`ÉCHEC : ${label}`);
  console.log(`✔ ${label}`);
};
function totp(secret) {
  const bits = [...secret]
    .map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0'))
    .join('');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const t = Buffer.alloc(8);
  t.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const h = createHmac('sha1', key).update(t).digest();
  const at = h[19] & 15;
  return String((h.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
class Session {
  cookie = '';
  async call(method, url, body, status = [200, 201, 202, 204]) {
    const form = body instanceof FormData;
    const r = await fetch(`${base}/api/v1${url}`, {
      method,
      headers: {
        'x-requested-with': 'audit',
        cookie: this.cookie,
        ...(body && !form ? { 'content-type': 'application/json' } : {}),
      },
      body: form ? body : body && JSON.stringify(body),
    });
    const set = r.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0];
    if (![status].flat().includes(r.status))
      throw new Error(`${method} ${url} : ${r.status} ${await r.text()}`);
    const data = Buffer.from(await r.arrayBuffer());
    return r.headers.get('content-type')?.includes('json') ? JSON.parse(data) : data;
  }
  async login(email, known) {
    const { step } = await this.call('POST', '/auth/login', { email, password });
    if (step === 'ENROLL') {
      const { secret } = await this.call('POST', '/auth/2fa/totp/setup');
      await this.call('POST', '/auth/2fa/totp/confirm', { code: totp(secret) });
      return secret;
    }
    await this.call('POST', '/auth/2fa/verify', { method: 'totp', code: totp(known) });
    return known;
  }
  async job(id) {
    for (let i = 0; i < 120; i++) {
      const j = await this.call('GET', `/jobs/${id}`);
      if (j.status === 'TERMINEE') return j;
      if (j.status === 'ECHEC') throw new Error(j.error);
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error('Tâche trop longue');
  }
}
const s = new Session();
const file = async (id) => {
  const { url } = await s.call('POST', `/documents/${id}/link`);
  const r = await fetch(new URL(url, base));
  return { url, status: r.status, data: Buffer.from(await r.arrayBuffer()) };
};
/** Archive ZIP sans compression. */
function zip(files) {
  const local = [];
  const central = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text);
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(data.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(name.length, 22);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    const entry = Buffer.concat([Buffer.from('PK\x03\x04'), common, Buffer.from(name), data]);
    local.push(entry);
    central.push(Buffer.from('PK\x01\x02\x14\x00'), common, tail, Buffer.from(name));
    offset += entry.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(local.length, 4);
  end.writeUInt16LE(local.length, 6);
  end.writeUInt32LE(directory.length, 8);
  end.writeUInt32LE(offset, 12);
  return Buffer.concat([...local, directory, Buffer.from('PK\x05\x06'), end]);
}
const sha = (b) => createHash('sha256').update(b).digest('hex');

if (mode === 'relecture') {
  // Après une restauration : les données et la pièce d'origine sont de nouveau là, intactes.
  const state = JSON.parse(readFileSync(STATE, 'utf8'));
  await s.login('associe@demo.test', state.secret);
  ok((await s.call('GET', '/audit/verify')).ok, "la piste d'audit restaurée est intacte");
  ok(sha((await file(state.documentId)).data) === state.sha, 'la pièce restaurée est identique');
  process.exit(0);
}

ok((await fetch(`${base}/connexion`)).ok, 'le site répond');
await s.call('GET', '/missions', undefined, 401);
const secret = await s.login('associe@demo.test');
ok(true, 'connexion avec double authentification');
const [mission] = await s.call('GET', '/missions');
const detail = await s.call('GET', `/missions/${mission.id}`);
const sheet = detail.cycles[0].worksheets[0];

const rows = Array.from(
  { length: 2500 },
  (_, i) => `${601000 + i};Achat ${i};1000;0\n${701000 + i};Vente ${i};0;1000`,
);
const form = new FormData();
form.append('file', new Blob([`Compte;Intitulé;Débit;Crédit\n${rows.join('\n')}\n`]), 'charge.csv');
const start = Date.now();
const p = await s.call('POST', `/missions/${mission.id}/balances/preview`, form);
const { jobId } = await s.call(
  'POST',
  `/missions/${mission.id}/balances/N/import?file=${encodeURIComponent(p.fileKey)}&name=charge.csv`,
  p.mapping,
);
const result = (await s.job(jobId)).result;
const seconds = (Date.now() - start) / 1000;
ok(
  result.imported && result.lines === 5000 && seconds < 10,
  `balance de 5 000 lignes importée en ${seconds.toFixed(1)} s`,
);

const upload = async (name, content, mimeType = 'application/pdf') => {
  const d = await s.call('POST', `/missions/${mission.id}/documents`, {
    name,
    mimeType,
    size: content.length,
    worksheetId: sheet.id,
  });
  const put = await fetch(new URL(d.upload.url, base), {
    method: 'PUT',
    headers: d.upload.headers,
    body: content,
  });
  if (!put.ok) throw new Error(`Envoi de ${name} : ${put.status} ${await put.text()}`);
  await s.call('POST', `/documents/${d.id}/complete`);
  for (let i = 0; i < 60; i++) {
    const row = (await s.call('GET', `/missions/${mission.id}/documents`)).find(
      (x) => x.id === d.id,
    );
    if (row.status !== 'ANALYSE') return row;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Analyse antivirus trop longue');
};
const pdf = Buffer.from(`%PDF-1.4\n1 0 obj<<>>endobj\n% ${secret.length} essai\n%%EOF\n`);
const piece = await upload('piece.pdf', pdf);
const got = await file(piece.id);
ok(
  piece.status === 'DISPONIBLE' && got.data.equals(pdf),
  'pièce envoyée, analysée et relue par lien signé',
);
if (got.url.includes('X-Amz-')) {
  const bare = got.url.split('?')[0];
  ok((await fetch(bare)).status === 403, 'pièce refusée sans lien signé');
  const forged = got.url.replace(
    /X-Amz-Signature=./,
    (m) => m.slice(0, -1) + (m.endsWith('0') ? '1' : '0'),
  );
  ok((await fetch(forged)).status === 403, 'lien signé falsifié refusé');
  // Fichier d'essai standard des antivirus (inoffensif), reconstitué pour ne pas alerter celui du poste.
  const eicar = [
    'X5O!P%@AP[4\\PZX54(P^)7CC)7}$',
    'EICAR-STANDARD-ANTIVIRUS-TEST-FILE',
    '!$H+H*',
  ].join('');
  // Reconnu seulement s'il est seul dans son fichier : il est donc glissé dans un classeur Excel.
  // Le contrôle de type accepte ce classeur, seul l'antivirus peut donc le refuser.
  const xlsx = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const sain = zip({ '[Content_Types].xml': '<Types/>', 'xl/note.txt': 'rien' });
  const clean = await upload('sain.xlsx', sain, xlsx);
  ok(clean.status === 'DISPONIBLE', 'classeur sain accepté');
  const piege = zip({ '[Content_Types].xml': '<Types/>', 'xl/note.txt': eicar });
  const infected = await upload('virus.xlsx', piege, xlsx);
  ok(infected.status === 'REJETEE', "fichier d'essai antivirus refusé par ClamAV");
}
ok(
  (await s.call('GET', `/missions/${mission.id}/synthesis/pdf`)).subarray(0, 5).toString() ===
    '%PDF-',
  'PDF de synthèse produit',
);
const { jobId: zipJob } = await s.call('POST', `/missions/${mission.id}/export`);
await s.job(zipJob);
const { url } = await s.call('POST', `/jobs/${zipJob}/link`);
const archive = Buffer.from(await (await fetch(new URL(url, base))).arrayBuffer());
ok(
  archive.subarray(0, 2).toString() === 'PK',
  `archive du dossier produite (${Math.round(archive.length / 1024)} Ko)`,
);
ok((await s.call('GET', '/audit/verify')).ok, "piste d'audit intacte");
writeFileSync(STATE, JSON.stringify({ secret, documentId: piece.id, sha: sha(pdf) }));
