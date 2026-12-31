import { Controller, Get, Injectable, Module, NotFoundException, Param, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { formatAmount, ROLE_LABELS, visaCircuit } from '@audit/shared';
import type { Response } from 'express';
import { actor } from '../core/context';
import { auditEvent, Db, type Tx } from '../core/db';
import { Can, Id } from '../core/http';
import { missionAccess, userNames } from '../missions/access';
import { MissionsModule, MissionsService } from '../missions/missions';
import { tableWorkbook } from './excel';
import { page, PdfService, table } from './pdf';

export const EFFECTS: Record<string, string> = {
  RESULTAT: 'Résultat',
  CAPITAUX: 'Capitaux propres',
  PRESENTATION: 'Présentation',
};
const STATUS: Record<string, string> = { OUVERT: 'Ouvert', REPONDU: 'Répondu', CLOTURE: 'Clôturé' };

const lastVisa = (s: { visas: { signedAt: Date }[] }) => s.visas.at(-1)?.signedAt.getTime() ?? 0;

@Injectable()
export class SynthesisService {
  constructor(
    private readonly db: Db,
    private readonly missions: MissionsService,
  ) {}

  async build(tx: Tx, missionId: string) {
    const { mission } = await missionAccess(tx, missionId);
    const [sheets, anomalies, notes] = [
      await tx.worksheet.findMany({
        where: { missionId },
        include: { visas: { where: { revokedAt: null } } },
        orderBy: { createdAt: 'asc' },
      }),
      await tx.anomaly.findMany({ where: { missionId }, orderBy: { createdAt: 'asc' } }),
      await tx.reviewNote.findMany({
        where: { missionId, status: { not: 'CLOTURE' } },
        include: { worksheet: true },
        orderBy: { createdAt: 'asc' },
      }),
    ];
    const names = await userNames(
      tx,
      notes.flatMap((n) => [n.authorId, n.assigneeId]),
    );
    const progress = (await this.missions.progress(tx, [missionId])).get(missionId)!;
    const circuit = visaCircuit(mission);
    const sheet = new Map(sheets.map((s) => [s.id, s]));
    // Seules les anomalies au-dessus du seuil insignifiant et non corrigées entrent dans le cumul.
    const retained = anomalies.filter((a) => !a.corrected && a.amount > mission.trivialThreshold);
    const cumulative = retained
      .filter((a) => a.effect !== 'PRESENTATION')
      .reduce((s, a) => s + a.amount, 0n);
    return {
      mission: {
        id: mission.id,
        entity: mission.entity.name,
        fiscalYear: mission.fiscalYear,
        status: mission.status,
      },
      thresholds: {
        materiality: mission.materiality,
        planning: mission.planningMateriality,
        trivial: mission.trivialThreshold,
      },
      anomalies: anomalies.map((a) => ({
        ...a,
        retained: retained.includes(a),
        worksheet: sheet.get(a.worksheetId)?.title ?? '',
        cycleCode: sheet.get(a.worksheetId)?.cycleCode ?? '',
      })),
      cumulative,
      exceeds: cumulative > mission.materiality,
      openNotes: notes.map((n) => ({
        id: n.id,
        worksheetId: n.worksheetId,
        text: n.text,
        status: n.status,
        cycleCode: n.worksheet.cycleCode,
        worksheet: n.worksheet.title,
        author: names[n.authorId] ?? '',
        assignee: names[n.assigneeId ?? ''] ?? '',
        createdAt: n.createdAt,
      })),
      missingVisas: sheets
        .filter((s) => s.visas.length < circuit.length)
        .map((s) => ({
          worksheetId: s.id,
          cycleCode: s.cycleCode,
          worksheet: s.title,
          done: s.visas.length,
          total: circuit.length,
          next: circuit[s.visas.length]!,
        })),
      worksheets: sheets.length,
      progress,
      calendar: {
        planningOn: mission.planningOn,
        interimOn: mission.interimOn,
        finalOn: mission.finalOn,
        reportOn: mission.reportOn,
      },
    };
  }
  get(id: string) {
    return this.db.tenant((tx) => this.build(tx, id));
  }
  forExport(id: string, format: string) {
    return this.db.tenant(async (tx) => {
      await missionAccess(tx, id, 'mission.export');
      const data = await this.build(tx, id);
      await auditEvent(tx, 'export.synthese', { type: 'missions', id, missionId: id }, { format });
      return {
        data,
        cabinet: (await tx.cabinet.findUniqueOrThrow({ where: { id: actor().cabinetId } })).name,
      };
    });
  }

  dashboard() {
    return this.db.tenant(async (tx) => {
      const missions = await tx.mission.findMany({
        where: { status: 'EN_COURS' },
        include: { entity: true, members: true },
      });
      const ids = missions.map((m) => m.id);
      const progress = await this.missions.progress(tx, ids);
      const notes = await tx.reviewNote.findMany({
        where: { missionId: { in: ids }, status: { not: 'CLOTURE' } },
        select: { assigneeId: true },
      });
      const members = await tx.cabinetMember.findMany({
        where: { active: true, role: { not: 'ADMIN_CABINET' } },
        include: { user: true },
      });
      const today = new Date(new Date().toISOString().slice(0, 10));
      const sheets = await tx.worksheet.findMany({
        where: { missionId: { in: ids } },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          missionId: true,
          cycleCode: true,
          title: true,
          locked: true,
          visas: { where: { revokedAt: null }, orderBy: { level: 'asc' } },
          _count: {
            select: {
              procedures: { where: { status: 'A_FAIRE' } },
              notes: { where: { status: { not: 'CLOTURE' } } },
            },
          },
        },
      });
      type Stage = 'toStart' | 'inProgress' | 'inReview' | 'locked';
      const stageOf = (s: (typeof sheets)[number]): Stage =>
        s.locked
          ? 'locked'
          : s.visas.length
            ? 'inReview'
            : progress.get(s.missionId)!.sheets[s.id]
              ? 'inProgress'
              : 'toStart';
      const stages: Record<Stage, number> = { toStart: 0, inProgress: 0, inReview: 0, locked: 0 };
      for (const s of sheets) stages[stageOf(s)]++;

      // Les feuilles prêtes dont le prochain visa revient à la personne connectée, la plus ancienne d'abord.
      const me = actor().userId;
      const byMission = new Map(missions.map((m) => [m.id, m]));
      const waiting = sheets
        .filter((s) => {
          const m = byMission.get(s.missionId)!;
          const role = m.members.find((x) => x.userId === me)?.role;
          return (
            !s.locked &&
            !!role &&
            visaCircuit(m)[s.visas.length] === role &&
            !s._count.procedures &&
            !s.visas.some((v) => v.userId === me)
          );
        })
        .sort((x, y) => lastVisa(x) - lastVisa(y));
      const isWaiting = new Set(waiting.map((s) => s.id));
      const names = await userNames(
        tx,
        waiting.slice(0, 5).flatMap((s) => s.visas.map((v) => v.userId)),
      );
      const awaiting = {
        total: waiting.length,
        sheets: waiting.slice(0, 5).map((s) => ({
          id: s.id,
          missionId: s.missionId,
          entity: byMission.get(s.missionId)!.entity.name,
          fiscalYear: byMission.get(s.missionId)!.fiscalYear,
          cycleCode: s.cycleCode,
          title: s.title,
          openNotes: s._count.notes,
          circuit: visaCircuit(byMission.get(s.missionId)!).map((role, i) => ({
            role,
            name: s.visas[i] ? names[s.visas[i].userId] : null,
            signedAt: s.visas[i]?.signedAt ?? null,
          })),
        })),
      };
      /** État d'un cycle : celui de sa feuille, ou le moins avancé quand il en compte plusieurs. */
      const cell = (missionId: string, code: string) => {
        const own = sheets.filter((s) => s.missionId === missionId && s.cycleCode === code);
        if (!own.length) return null;
        const states = own.map(stageOf);
        const stage: Stage = states.every((x) => x === states[0])
          ? states[0]!
          : states.some((x) => x === 'toStart' || x === 'inProgress')
            ? 'inProgress'
            : 'inReview';
        return {
          stage,
          progress: progress.get(missionId)!.cycles[code] ?? 0,
          visas: Math.min(...own.map((s) => s.visas.length)),
          mine: own.some((s) => isWaiting.has(s.id)),
          sheetId: own.length === 1 ? own[0]!.id : null,
        };
      };
      // Huit semaines, du lundi au dimanche, la semaine en cours comprise (Dakar est à l'heure UTC).
      const WEEK = 7 * 86_400_000;
      const monday = today.getTime() - ((today.getUTCDay() + 6) % 7) * 86_400_000;
      const first = monday - 7 * WEEK;
      const visas = await tx.visa.findMany({
        where: { revokedAt: null, signedAt: { gte: new Date(first) } },
        select: { signedAt: true },
      });
      const visasByWeek = Array.from({ length: 8 }, (_, i) => ({
        week: new Date(first + i * WEEK).toISOString().slice(0, 10),
        count: visas.filter((v) => Math.floor((v.signedAt.getTime() - first) / WEEK) === i).length,
      }));
      const auditCycles = await tx.auditCycle.findMany({ orderBy: { position: 'asc' } });
      const cycles = auditCycles.map((c) => {
        const values = missions
          .map((m) => progress.get(m.id)!.cycles[c.code])
          .filter((v) => v !== undefined);
        const sum = values.reduce((n, v) => n + v, 0);
        return {
          code: c.code,
          label: c.label,
          progress: values.length ? Math.round(sum / values.length) : 0,
        };
      });
      const rows = missions.map((m) => ({
        id: m.id,
        entity: m.entity.name,
        fiscalYear: m.fiscalYear,
        progress: progress.get(m.id)!.total,
        reportOn: m.reportOn,
        late: !!m.reportOn && m.reportOn < today,
        visaLevels: visaCircuit(m).length,
        cells: auditCycles.map((c) => cell(m.id, c.code)),
      }));
      // Un rapport en retard reste affiché ; les autres étapes passées ne demandent plus rien.
      const deadlines = missions
        .flatMap((m) =>
          (
            [
              ['PLANIFICATION', m.planningOn],
              ['INTERIM', m.interimOn],
              ['FINAL', m.finalOn],
              ['RAPPORT', m.reportOn],
            ] as const
          ).flatMap(([kind, on]) =>
            on && (on >= today || kind === 'RAPPORT')
              ? [
                  {
                    missionId: m.id,
                    entity: m.entity.name,
                    kind,
                    on,
                    days: Math.round((on.getTime() - today.getTime()) / 86_400_000),
                  },
                ]
              : [],
          ),
        )
        .sort((x, y) => x.days - y.days)
        .slice(0, 5);
      return {
        inProgress: rows.length,
        late: rows.filter((r) => r.late).length,
        openNotes: notes.length,
        closed: await tx.mission.count({ where: { status: 'CLOTUREE' } }),
        sheets: stages,
        awaiting,
        deadlines,
        visasByWeek,
        cycles,
        missions: rows,
        workload: members
          .map((m) => ({
            userId: m.userId,
            name: m.user.fullName,
            role: m.role,
            missions: missions.filter((x) => x.members.some((y) => y.userId === m.userId)).length,
            openNotes: notes.filter((n) => n.assigneeId === m.userId).length,
          }))
          .sort((a, b) => b.missions - a.missions),
      };
    });
  }
}
type Synthesis = Awaited<ReturnType<SynthesisService['build']>>;

const anomalyRows = (d: Synthesis) =>
  d.anomalies.map(
    (a) =>
      [
        a.cycleCode,
        a.worksheet,
        a.description,
        EFFECTS[a.effect]!,
        a.corrected ? 'Corrigée' : a.retained ? 'Retenue' : 'Insignifiante',
        a.amount,
      ] as const,
  );
export function synthesisHtml(d: Synthesis, cabinet: string) {
  return page(
    'Synthèse de la mission',
    `${cabinet} — ${d.mission.entity} — exercice ${d.mission.fiscalYear}`,
    `
    <h2>Anomalies relevées</h2>${table(
      ['Cycle', 'Feuille', 'Description', 'Effet', 'Suite', 'Montant (FCFA)'],
      anomalyRows(d).map((r) => [...r.slice(0, 5).map(String), formatAmount(r[5])]),
      [5],
    )}
    <p><b>Cumul des anomalies non corrigées :</b> ${formatAmount(d.cumulative)} FCFA — seuil de signification : ${formatAmount(d.thresholds.materiality)} FCFA — <b${d.exceeds ? ' class="s"' : ''}>${d.exceeds ? 'seuil dépassé' : 'sous le seuil'}</b></p>
    <h2>Points ouverts</h2>${table(
      ['Cycle', 'Feuille', 'Note', 'Statut', 'Destinataire'],
      d.openNotes.map((n) => [n.cycleCode, n.worksheet, n.text, STATUS[n.status]!, n.assignee]),
    )}
    <h2>Avancement par cycle</h2>${table(
      ['Cycle', 'Avancement'],
      Object.entries(d.progress.cycles).map(([c, p]) => [c, `${p} %`]),
      [1],
    )}
    <h2>Visas manquants</h2>${table(
      ['Cycle', 'Feuille', 'Visas', 'Prochain visa'],
      d.missingVisas.map((v) => [
        v.cycleCode,
        v.worksheet,
        `${v.done}/${v.total}`,
        ROLE_LABELS[v.next],
      ]),
    )}`,
  );
}

@ApiTags('Synthèses et tableaux de bord')
@Controller()
class SynthesisController {
  constructor(
    private readonly s: SynthesisService,
    private readonly pdf: PdfService,
  ) {}
  @Get('dashboard') @Can('dashboard.cabinet') dashboard() {
    return this.s.dashboard();
  }
  @Get('missions/:id/synthesis') get(@Id() id: string) {
    return this.s.get(id);
  }
  @Get('missions/:id/synthesis/:format') async export(
    @Id() id: string,
    @Param('format') format: string,
    @Res() res: Response,
  ) {
    if (!['pdf', 'xlsx'].includes(format)) throw new NotFoundException();
    const { data, cabinet } = await this.s.forExport(id, format);
    const body =
      format === 'pdf'
        ? await this.pdf.render(synthesisHtml(data, cabinet))
        : await tableWorkbook(
            'Anomalies',
            ['Cycle', 'Feuille', 'Description', 'Effet', 'Suite', 'Montant'],
            anomalyRows(data).map((r) => [...r]),
          );
    res
      .type(format)
      .setHeader(
        'Content-Disposition',
        `attachment; filename="synthese-${data.mission.fiscalYear}.${format}"`,
      );
    res.send(body);
  }
}
@Module({
  imports: [MissionsModule],
  controllers: [SynthesisController],
  providers: [SynthesisService],
  exports: [SynthesisService],
})
export class SynthesisModule {}
