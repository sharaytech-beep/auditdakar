import type { INestApplicationContext } from '@nestjs/common';
import { visaCircuit, type GlobalRole, type RichText } from '@audit/shared';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { DEMO_CABINET_ID, DEMO_OPERATOR, demoEmail } from '../auth/demo';
import { hashPassword } from '../auth/passwords';
import { BalancesService } from '../balances/balances';
import { ClosingService } from '../closing/closing';
import { config } from '../core/config';
import { requestContext } from '../core/context';
import { randomToken } from '../core/crypto';
import { Db } from '../core/db';
import { Jobs } from '../core/jobs';
import { Storage } from '../core/storage';
import { MissionsService } from '../missions/missions';
import { ReviewsService } from '../reviews/reviews';
import { contentHash } from '../worksheets/content';
import { seedDemo } from './demo';

const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const say = (text: string): RichText => ({ blocks: [{ type: 'p', text }] });

interface Spec {
  name: string;
  sector: string;
  /** Multiplie la balance d'exemple, en dixièmes. */
  scale: number;
  locked: number;
  review: number;
  started: number;
  report: number;
  eqcr?: boolean;
}
const SPECS: Spec[] = [
  {
    name: 'Baobab Agro SARL (fictif)',
    sector: 'Agroalimentaire',
    scale: 7,
    locked: 3,
    review: 4,
    started: 3,
    report: 95,
  },
  {
    name: 'Pirogue Transport SA (fictif)',
    sector: 'Transport',
    scale: 13,
    locked: 8,
    review: 3,
    started: 1,
    report: 40,
    eqcr: true,
  },
  {
    name: 'Ndar Textile SA (fictif)',
    sector: 'Industrie',
    scale: 5,
    locked: 1,
    review: 2,
    started: 3,
    report: -12,
  },
  {
    name: 'Sahel Énergie SA (fictif)',
    sector: 'Énergie',
    scale: 24,
    locked: 5,
    review: 3,
    started: 3,
    report: 74,
    eqcr: true,
  },
  {
    name: 'Gorée Hôtels SA (fictif)',
    sector: 'Hôtellerie',
    scale: 9,
    locked: 0,
    review: 2,
    started: 5,
    report: 128,
  },
];
const ANOMALIES: [string, string, 'RESULTAT' | 'CAPITAUX' | 'PRESENTATION', boolean][] = [
  ['Facture de décembre comptabilisée sur le mauvais exercice', '1850000', 'RESULTAT', false],
  ['Dépréciation insuffisante de créances anciennes', '2400000', 'RESULTAT', false],
  ['Reclassement entre dettes à court et à long terme', '3100000', 'PRESENTATION', true],
  ['Écart d’inventaire non justifié', '180000', 'RESULTAT', false],
];
const NOTES = [
  'Joindre la confirmation reçue de la banque et rapprocher le solde.',
  'Préciser la méthode de sélection de l’échantillon.',
  'Le montant ne correspond pas à la balance : vérifier la dernière version importée.',
  'Conclusion à compléter avant le visa suivant.',
];

/** Au démarrage de la démonstration seulement : remplit la base vide. Tout est inventé, y compris les dates. */
export async function prepareDemo(app: INestApplicationContext) {
  if (!config().DEMO_MODE) return;
  const db = app.get(Db);
  const seeded = await db.auth((tx) =>
    tx.user.findUnique({ where: { email: demoEmail(DEMO_OPERATOR.key) } }),
  );
  if (seeded) return;
  // Un premier essai interrompu laisse une base à moitié remplie : on ouvre quand même, la nuit la remettra à neuf.
  const partial = await db.auth((tx) =>
    tx.user.findUnique({ where: { email: demoEmail('associe') } }),
  );
  if (!partial) {
    await seedDemo(app);
    await fill(app);
  }
  const passwordHash = await hashPassword(randomToken());
  await db.auth((tx) =>
    tx.user.create({
      data: {
        email: demoEmail(DEMO_OPERATOR.key),
        fullName: DEMO_OPERATOR.fullName,
        passwordHash,
        isPlatformAdmin: true,
      },
    }),
  );
  if (!partial) await subscriptions(app);
}

async function fill(app: INestApplicationContext) {
  const [db, missions, balances, reviews, jobs] = [
    app.get(Db),
    app.get(MissionsService),
    app.get(BalancesService),
    app.get(ReviewsService),
    app.get(Jobs),
  ];
  const cabinetId = DEMO_CABINET_ID;
  const members = await db.auth((tx) =>
    tx.cabinetMember.findMany({ where: { cabinetId }, select: { userId: true, role: true } }),
  );
  const who = Object.fromEntries(members.map((m) => [m.role, m.userId])) as Record<
    GlobalRole,
    string
  >;
  const as = <T>(role: GlobalRole, fn: () => Promise<T>) =>
    requestContext.run(
      {
        ip: 'serveur',
        agent: 'démonstration',
        actor: { userId: who[role], cabinetId, role, isPlatformAdmin: false },
      },
      fn,
    );
  const visaRole = {
    AUDITEUR: 'AUDITEUR',
    CHEF_MISSION: 'CHEF_MISSION',
    EQCR: 'REVISEUR_INDEPENDANT',
    ASSOCIE: 'ASSOCIE',
  } as const;
  let turn = 0;

  /** Fait avancer les feuilles d'une mission : verrouillées, en revue, commencées, puis à faire. */
  const advance = async (
    missionId: string,
    plan: Pick<Spec, 'locked' | 'review' | 'started'>,
    age = 0,
  ) => {
    const { sheets, circuit } = await as('ASSOCIE', () =>
      db.tenant(async (tx) => ({
        sheets: await tx.worksheet.findMany({
          where: { missionId },
          orderBy: { createdAt: 'asc' },
          include: { procedures: { orderBy: { position: 'asc' } }, answers: true },
        }),
        circuit: visaCircuit(await tx.mission.findUniqueOrThrow({ where: { id: missionId } })),
      })),
    );
    const touched = plan.locked + plan.review + plan.started;
    for (const [i, sheet] of sheets.slice(0, touched).entries()) {
      turn += 1;
      const full = i < plan.locked + plan.review;
      const done = sheet.procedures.slice(0, full ? undefined : 1 + (turn % 3));
      const anomaly = turn % 4 === 1 ? ANOMALIES[(turn >> 2) % ANOMALIES.length] : undefined;
      await as('AUDITEUR', () =>
        db.tenant(async (tx) => {
          const by = { updatedBy: who.AUDITEUR, updatedAt: new Date() };
          await tx.procedure.updateMany({
            where: { id: { in: done.map((p) => p.id) } },
            data: { status: 'FAIT', comment: 'Contrôle réalisé sur un échantillon fictif.', ...by },
          });
          if (anomaly && done[0]) {
            await tx.procedure.update({ where: { id: done[0].id }, data: { status: 'CONSTAT' } });
            const [description, amount, effect, corrected] = anomaly;
            await tx.anomaly.create({
              data: {
                cabinetId,
                missionId,
                worksheetId: sheet.id,
                description,
                amount: BigInt(amount),
                effect,
                corrected,
                createdBy: who.AUDITEUR,
              },
            });
          }
          if (full)
            for (const [kind, answer] of [
              ['OUI_NON', 'OUI'],
              ['TEXTE', 'Procédure décrite par la direction (exemple fictif).'],
            ] as const)
              await tx.questionAnswer.updateMany({
                where: {
                  worksheetId: sheet.id,
                  kind: kind === 'OUI_NON' ? kind : { not: 'OUI_NON' },
                },
                data: { answer, ...by },
              });
          await tx.worksheet.update({
            where: { id: sheet.id },
            data: {
              findings: say('Les contrôles prévus ont été menés sur des données fictives.'),
              ...(full
                ? { conclusion: say('Les éléments obtenus permettent de conclure sur ce cycle.') }
                : {}),
              version: { increment: 1 },
              ...by,
            },
          });
        }),
      );
      if (!full) continue;
      const locked = i < plan.locked;
      const levels = locked ? circuit.length : 1 + (turn % (circuit.length - 1));
      const start = age || 10 + ((turn * 11) % 46);
      for (const [level, role] of circuit.slice(0, levels).entries())
        await as(visaRole[role], () =>
          db.tenant(async (tx) => {
            const at = new Date(
              Date.now() - (start - level * 3) * DAY + ((turn * 37) % 300) * 60_000,
            );
            // Aucun visa un samedi ou un dimanche.
            const weekend = [2, 0, 0, 0, 0, 0, 1][at.getUTCDay()]!;
            await tx.visa.create({
              data: {
                cabinetId,
                missionId,
                worksheetId: sheet.id,
                level,
                role,
                userId: who[visaRole[role]],
                contentHash: await contentHash(tx, sheet.id),
                signedAt: new Date(at.getTime() - weekend * DAY),
              },
            });
          }),
        );
      if (!locked && turn % 2 === 0) {
        const note = await as('CHEF_MISSION', () =>
          reviews.create({
            worksheetId: sheet.id,
            assigneeId: who.AUDITEUR,
            text: NOTES[(turn >> 1) % NOTES.length]!,
          }),
        );
        if (turn % 4 === 0)
          await as('AUDITEUR', () => reviews.reply(note.id, 'C’est corrigé, merci de relire.'));
      }
      if (locked)
        await as('ASSOCIE', () =>
          db.tenant((tx) =>
            tx.worksheet.update({ where: { id: sheet.id }, data: { locked: true } }),
          ),
        );
    }
  };

  const teranga = await as('ASSOCIE', () =>
    db.tenant((tx) => tx.mission.findFirstOrThrow({ orderBy: { createdAt: 'asc' } })),
  );
  const year = teranga.fiscalYear;
  // La démonstration est recréée chaque nuit : ses échéances suivent le calendrier.
  await as('ASSOCIE', () =>
    db.tenant((tx) =>
      tx.mission.update({ where: { id: teranga.id }, data: { reportOn: new Date(inDays(60)) } }),
    ),
  );
  await advance(teranga.id, { locked: 5, review: 4, started: 2 });

  const newMission = (mandateId: string, fiscalYear: number, report: string, eqcr = false) =>
    missions.create({
      mandateId,
      fiscalYear,
      startsOn: `${fiscalYear}-01-01`,
      endsOn: `${fiscalYear}-12-31`,
      planningOn: inDays(-70),
      interimOn: inDays(-35),
      finalOn: inDays(20),
      reportOn: report,
      materiality: '5000000',
      planningMateriality: '3500000',
      trivialThreshold: '250000',
      variationPercent: 10,
      visaLevels: 3,
      eqcrRequired: eqcr,
    });
  const team = async (id: string, eqcr = false) => {
    await missions.setMember(id, { userId: who.CHEF_MISSION, role: 'CHEF_MISSION' });
    await missions.setMember(id, { userId: who.AUDITEUR, role: 'AUDITEUR' });
    if (eqcr) await missions.setMember(id, { userId: who.REVISEUR_INDEPENDANT, role: 'EQCR' });
  };
  const data = path.resolve(process.cwd(), existsSync('data') ? 'data' : '../../data');
  /** Balance d'exemple à l'échelle du client. Montants entiers : la multiplication garde l'équilibre. */
  const balance = (file: string, scale: number) =>
    Buffer.from(
      readFileSync(path.join(data, file), 'utf8')
        .split(/\r?\n/)
        .map((line, i) => {
          const c = line.split(';');
          if (!i || c.length < 4) return line;
          const by = (v: string) => String((BigInt(v || '0') * BigInt(scale)) / 10n);
          return [c[0], c[1], by(c[2]!), by(c[3]!)].join(';');
        })
        .join('\n'),
    );

  for (const spec of SPECS) {
    const mission = await as('ASSOCIE', async () => {
      const entity = await missions.createEntity({
        name: spec.name,
        legalForm: spec.name.includes('SARL') ? 'SARL' : 'SA',
        sector: spec.sector,
        address: 'Sénégal',
        managers: 'Direction fictive',
      });
      const mandate = await missions.createMandate(entity.id, {
        type: 'LEGAL',
        appointedOn: `${year - 1}-05-15`,
        appointedBy: 'Assemblée générale ordinaire',
        firstYear: year - 1,
        lastYear: year + 4,
      });
      const m = await newMission(mandate.id, year, inDays(spec.report), spec.eqcr);
      await team(m.id, spec.eqcr);
      for (const [period, file] of [
        ['N', 'balance_N.csv'],
        ['N1', 'balance_N-1.csv'],
      ] as const) {
        const p = await balances.preview(m.id, {
          buffer: balance(file, spec.scale),
          originalname: file,
        });
        await balances.start(m.id, period, p.fileKey, file, p.mapping!);
        await jobs.idle();
      }
      return m;
    });
    await advance(mission.id, spec);
  }

  // L'exercice précédent de la première société : un dossier complet, clôturé et consultable.
  const closed = await as('ASSOCIE', async () => {
    const m = await newMission(teranga.mandateId, year - 1, `${year}-04-30`);
    await team(m.id);
    return m;
  });
  await advance(closed.id, { locked: 1000, review: 0, started: 0 }, 240);
  await as('ASSOCIE', () => app.get(ClosingService).close(closed.id));
}

/** Formules, paiement et dossier à analyser : de quoi essayer l'espace du super administrateur. Tout est fictif. */
async function subscriptions(app: INestApplicationContext) {
  const db = app.get(Db);
  const operator = await db.auth((tx) =>
    tx.user.findUniqueOrThrow({ where: { email: demoEmail(DEMO_OPERATOR.key) } }),
  );
  const pdf = Buffer.from(
    '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 420 300]/Contents 4 0 R/Resources<</Font<</F<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>>>>>>>endobj\n4 0 obj<</Length 56>>stream\nBT /F 20 Tf 60 150 Td (Document fictif de test) Tj ET \nendstream endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
  );
  const pending = randomUUID();
  const customer = randomUUID();
  for (const [id, name, status, orderNumber] of [
    [pending, 'Cabinet Sahel Audit (fictif)', 'EN_ANALYSE', 'DEMO-002'],
    [customer, 'Cabinet Casamance Conseil (fictif)', 'ACTIF', 'DEMO-003'],
  ] as const)
    await requestContext.run(
      {
        ip: 'serveur',
        agent: 'démonstration',
        actor: { userId: operator.id, cabinetId: id, role: 'ADMIN_CABINET', isPlatformAdmin: true },
      },
      async () => {
        await db.tenant((tx) =>
          tx.cabinet.create({
            data: {
              id,
              name,
              status,
              orderNumber,
              taxId: '000000000 0A0 (fictif)',
              tradeRegister: 'SN-DKR-0000-B-00000 (fictif)',
              address: 'Dakar',
              phone: '+221 00 000 00 00',
              signatoryName: 'Aïssatou Exemple',
              planId: 'ESSENTIEL',
              submittedAt: new Date(),
            },
          }),
        );
        for (const [kind, file] of [
          ['ORDRE', 'attestation-ordre.pdf'],
          ['RCCM', 'rccm.pdf'],
        ] as const) {
          const objectKey = `${id}/inscription/${randomToken()}`;
          await app.get(Storage).put(objectKey, pdf, 'application/pdf');
          await db.tenant((tx) =>
            tx.cabinetDocument.create({
              data: {
                cabinetId: id,
                kind,
                name: file,
                mimeType: 'application/pdf',
                size: pdf.length,
                objectKey,
                uploadedBy: operator.id,
              },
            }),
          );
        }
      },
    );
  await requestContext.run(
    {
      ip: 'serveur',
      agent: 'démonstration',
      actor: { userId: operator.id, cabinetId: customer, role: null, isPlatformAdmin: true },
    },
    async () => {
      await db.platform(async (tx) => {
        for (const [id, monthlyPrice, yearlyPrice] of [
          ['ESSENTIEL', 25_000n, 250_000n],
          ['CABINET', 60_000n, 600_000n],
        ] as const)
          await tx.plan.update({ where: { id }, data: { monthlyPrice, yearlyPrice } });
        await tx.platformSettings.update({
          where: { id: 1 },
          data: {
            paymentInstructions:
              'Démonstration : ne payez rien. Saisissez une référence fictive pour essayer.',
          },
        });
        const paidUntil = new Date(Date.now() + 120 * DAY);
        await tx.cabinet.update({
          where: { id: DEMO_CABINET_ID },
          data: { planId: 'CABINET', paidUntil },
        });
        await tx.cabinet.update({
          where: { id: customer },
          data: { trialEndsAt: new Date(Date.now() + 5 * DAY) },
        });
      });
      await db.tenant((tx) =>
        tx.payment.create({
          data: {
            cabinetId: customer,
            planId: 'ESSENTIEL',
            months: 12,
            amount: 250_000n,
            method: 'WAVE',
            reference: 'FICTIF-0001',
            declaredBy: operator.id,
          },
        }),
      );
    },
  );
}
