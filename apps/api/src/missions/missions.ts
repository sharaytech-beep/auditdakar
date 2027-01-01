import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Module,
  NotFoundException,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  can,
  canInMission,
  createMissionSchema,
  entitySchema,
  mandateSchema,
  missionMemberSchema,
  updateMissionSchema,
  visaCircuit,
  type MissionRole,
} from '@audit/shared';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { actor } from '../core/context';
import { Db, type Tx } from '../core/db';
import { badRequest, Can, conflict, DocBody, forbidden, Id, ZBody } from '../core/http';
import { quotaReached } from '../subscriptions/quota';
import { day, missionAccess, userNames } from './access';

export const EMPTY_TEXT = { blocks: [] };
interface TemplateQuestion {
  label: string;
  kind: string;
}

@Injectable()
export class MissionsService {
  constructor(private readonly db: Db) {}

  // --- Entités auditées : les auditeurs ne voient que les clients de leurs missions.
  entities() {
    const a = actor();
    return this.db.tenant((tx) =>
      tx.entity.findMany({
        where: can(a.role, 'entities.write')
          ? {}
          : { missions: { some: { members: { some: { userId: a.userId } } } } },
        orderBy: { name: 'asc' },
        include: { mandates: { orderBy: { firstYear: 'desc' } } },
      }),
    );
  }
  createEntity(b: z.infer<typeof entitySchema>) {
    return this.db.tenant((tx) =>
      tx.entity.create({
        data: { cabinetId: actor().cabinetId, ...b, contactEmail: b.contactEmail || null },
      }),
    );
  }
  updateEntity(id: string, b: z.infer<typeof entitySchema>) {
    return this.db.tenant((tx) =>
      tx.entity.update({ where: { id }, data: { ...b, contactEmail: b.contactEmail || null } }),
    );
  }
  createMandate(entityId: string, b: z.infer<typeof mandateSchema>) {
    return this.db.tenant(async (tx) => {
      await tx.entity.findUniqueOrThrow({ where: { id: entityId } });
      return tx.mandate.create({
        data: { cabinetId: actor().cabinetId, entityId, ...b, appointedOn: day(b.appointedOn)! },
      });
    });
  }

  // --- Missions
  list(status?: string) {
    const a = actor();
    return this.db.tenant(async (tx) => {
      const missions = await tx.mission.findMany({
        where: {
          ...(status ? { status } : {}),
          ...(can(a.role, 'missions.readAll') ? {} : { members: { some: { userId: a.userId } } }),
        },
        include: { entity: true, mandate: true, members: true },
        orderBy: [{ fiscalYear: 'desc' }, { entity: { name: 'asc' } }],
      });
      const [names, progress] = [
        await userNames(
          tx,
          missions.flatMap((m) => m.members.map((x) => x.userId)),
        ),
        await this.progress(
          tx,
          missions.map((m) => m.id),
        ),
      ];
      return missions.map((m) => ({
        id: m.id,
        entity: m.entity.name,
        fiscalYear: m.fiscalYear,
        status: m.status,
        type: m.mandate.type,
        reportOn: m.reportOn,
        partner: m.members
          .filter((x) => x.role === 'ASSOCIE')
          .map((x) => names[x.userId])
          .join(', '),
        progress: progress.get(m.id)?.total ?? 0,
      }));
    });
  }

  /** Avancement : part des diligences traitées et des questions répondues, par mission, cycle et feuille. */
  async progress(tx: Tx, missionIds: string[]) {
    const sheets = await tx.worksheet.findMany({
      where: { missionId: { in: missionIds } },
      select: {
        id: true,
        missionId: true,
        cycleCode: true,
        procedures: { select: { status: true } },
        answers: { select: { answer: true } },
      },
    });
    const out = new Map<
      string,
      { total: number; cycles: Record<string, number>; sheets: Record<string, number> }
    >();
    const percent = (d: { done: number; all: number }) =>
      d.all ? Math.floor((d.done * 100) / d.all) : 0;
    for (const id of missionIds) {
      const cycles: Record<string, { done: number; all: number }> = {};
      const perSheet: Record<string, number> = {};
      const total = { done: 0, all: 0 };
      for (const s of sheets.filter((x) => x.missionId === id)) {
        const c = {
          done:
            s.procedures.filter((p) => p.status !== 'A_FAIRE').length +
            s.answers.filter((x) => x.answer).length,
          all: s.procedures.length + s.answers.length,
        };
        perSheet[s.id] = percent(c);
        const cycle = (cycles[s.cycleCode] ??= { done: 0, all: 0 });
        for (const t of [cycle, total]) {
          t.done += c.done;
          t.all += c.all;
        }
      }
      out.set(id, {
        total: percent(total),
        cycles: Object.fromEntries(Object.entries(cycles).map(([k, v]) => [k, percent(v)])),
        sheets: perSheet,
      });
    }
    return out;
  }

  async create(b: z.infer<typeof createMissionSchema>) {
    const a = actor();
    return this.db.tenant(async (tx) => {
      const mandate = await tx.mandate.findUnique({ where: { id: b.mandateId } });
      if (!mandate) throw new NotFoundException();
      if (b.fiscalYear < mandate.firstYear || b.fiscalYear > mandate.lastYear)
        throw badRequest(
          'HORS_MANDAT',
          `Le mandat couvre les exercices ${mandate.firstYear} à ${mandate.lastYear}`,
        );
      const full = await quotaReached(tx, 'missions');
      if (full) throw conflict('LIMITE_FORMULE', full);
      const { mandateId, fiscalYear, ...rest } = b;
      const mission = await tx.mission.create({
        data: {
          cabinetId: a.cabinetId,
          mandateId,
          entityId: mandate.entityId,
          fiscalYear,
          ...this.fields(rest),
        },
      });
      await tx.missionMember.create({
        data: {
          cabinetId: a.cabinetId,
          missionId: mission.id,
          userId: a.userId,
          role: a.role === 'ASSOCIE' ? 'ASSOCIE' : 'CHEF_MISSION',
        },
      });
      await this.createFolder(tx, mission.id);
      return mission;
    });
  }
  fields(b: z.infer<typeof updateMissionSchema>) {
    return {
      ...b,
      startsOn: day(b.startsOn)!,
      endsOn: day(b.endsOn)!,
      planningOn: day(b.planningOn),
      interimOn: day(b.interimOn),
      finalOn: day(b.finalOn),
      reportOn: day(b.reportOn),
      materiality: BigInt(b.materiality),
      planningMateriality: BigInt(b.planningMateriality),
      trivialThreshold: BigInt(b.trivialThreshold),
    };
  }
  /** Dossier annuel A1 à A13 créé depuis les trames ; une trame du cabinet remplace la trame globale de même titre. */
  async createFolder(tx: Tx, missionId: string) {
    const cabinetId = actor().cabinetId;
    const own = await tx.cabinetTemplate.findMany();
    const key = (t: { cycleCode: string; title: string }) => `${t.cycleCode}|${t.title}`;
    const base = (await tx.workpaperTemplate.findMany({ orderBy: { position: 'asc' } })).filter(
      (t) => !own.some((o) => key(o) === key(t)),
    );
    for (const t of [...base, ...own]) {
      const sheet = await tx.worksheet.create({
        data: {
          cabinetId,
          missionId,
          cycleCode: t.cycleCode,
          title: t.title,
          objectives: t.objectives,
          findings: EMPTY_TEXT,
          conclusion: EMPTY_TEXT,
        },
      });
      const common = { cabinetId, worksheetId: sheet.id };
      await tx.procedure.createMany({
        data: (t.procedures as string[]).map((label, position) => ({ ...common, position, label })),
      });
      await tx.questionAnswer.createMany({
        data: (t.questions as unknown as TemplateQuestion[]).map((q, position) => ({
          ...common,
          position,
          label: q.label,
          kind: q.kind,
        })),
      });
    }
  }

  detail(id: string) {
    return this.db.tenant(async (tx) => {
      const { mission, role } = await missionAccess(tx, id);
      const [cycles, sheets, progress, openNotes, names, next] = [
        await tx.auditCycle.findMany({ orderBy: { position: 'asc' } }),
        await tx.worksheet.findMany({
          where: { missionId: id },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            cycleCode: true,
            title: true,
            locked: true,
            visas: { where: { revokedAt: null }, select: { level: true } },
          },
        }),
        (await this.progress(tx, [id])).get(id)!,
        await tx.reviewNote.groupBy({
          by: ['worksheetId'],
          where: { missionId: id, status: { not: 'CLOTURE' } },
          _count: true,
        }),
        await userNames(
          tx,
          mission.members.map((m) => m.userId),
        ),
        await tx.mission.findUnique({
          where: { previousMissionId: id },
          select: { id: true, fiscalYear: true },
        }),
      ];
      const circuit = visaCircuit(mission);
      return {
        ...mission,
        myRole: role,
        circuit,
        nextMission: next,
        progress: progress.total,
        members: mission.members.map((m) => ({ ...m, fullName: names[m.userId] ?? '' })),
        cycles: cycles.map((c) => ({
          ...c,
          progress: progress.cycles[c.code] ?? 0,
          worksheets: sheets
            .filter((s) => s.cycleCode === c.code)
            .map((s) => ({
              id: s.id,
              title: s.title,
              locked: s.locked,
              progress: progress.sheets[s.id] ?? 0,
              visas: s.visas.map((v) => v.level).sort(),
              openNotes: openNotes.find((n) => n.worksheetId === s.id)?._count ?? 0,
            })),
        })),
      };
    });
  }
  update(id: string, b: z.infer<typeof updateMissionSchema>) {
    return this.db.tenant(async (tx) => {
      const { mission } = await missionAccess(tx, id, 'mission.manage');
      const circuitChanges =
        b.visaLevels !== mission.visaLevels || b.eqcrRequired !== mission.eqcrRequired;
      if (circuitChanges && (await tx.visa.count({ where: { missionId: id, revokedAt: null } })))
        throw conflict(
          'VISAS_EXISTANTS',
          'Le circuit de visas ne peut plus changer : des feuilles sont déjà visées',
        );
      return tx.mission.update({
        where: { id },
        data: this.fields(b) as Prisma.MissionUpdateInput,
      });
    });
  }
  async setMember(id: string, b: z.infer<typeof missionMemberSchema>) {
    await this.db.tenant(async (tx) => {
      const { mission } = await missionAccess(tx, id, 'mission.manage');
      const member = await tx.cabinetMember.findFirst({
        where: { userId: b.userId, active: true },
      });
      if (!member) throw new NotFoundException();
      this.assertAssignable(member.role, b.role);
      const others = mission.members.filter((m) => m.userId !== b.userId);
      await tx.missionMember.upsert({
        where: { missionId_userId: { missionId: id, userId: b.userId } },
        create: { cabinetId: actor().cabinetId, missionId: id, ...b },
        update: { role: b.role },
      });
      if (
        !others.some((m) => m.role === 'ASSOCIE' || m.role === 'CHEF_MISSION') &&
        !['ASSOCIE', 'CHEF_MISSION'].includes(b.role)
      )
        throw conflict(
          'SANS_RESPONSABLE',
          'La mission doit garder un associé ou un chef de mission',
        );
    });
  }
  /** Personne ne reçoit dans une mission un rôle supérieur à sa fonction dans le cabinet ; l'EQCR reste indépendant. */
  private assertAssignable(globalRole: string, role: MissionRole) {
    const allowed: Record<MissionRole, string[]> = {
      ASSOCIE: ['ASSOCIE'],
      CHEF_MISSION: ['ASSOCIE', 'CHEF_MISSION'],
      AUDITEUR: ['ASSOCIE', 'CHEF_MISSION', 'AUDITEUR'],
      EQCR: ['REVISEUR_INDEPENDANT', 'ASSOCIE'],
    };
    if (!allowed[role].includes(globalRole))
      throw forbidden('La fonction de cette personne dans le cabinet ne permet pas ce rôle');
  }
  async removeMember(id: string, userId: string) {
    await this.db.tenant(async (tx) => {
      const { mission } = await missionAccess(tx, id, 'mission.manage');
      if (
        !mission.members.some(
          (m) => m.userId !== userId && canInMission(m.role as MissionRole, 'mission.manage'),
        )
      )
        throw conflict(
          'SANS_RESPONSABLE',
          'La mission doit garder un associé ou un chef de mission',
        );
      await tx.missionMember.deleteMany({ where: { missionId: id, userId } });
    });
  }
}

@ApiTags('Clients et mandats')
@Controller('entities')
class EntitiesController {
  constructor(private readonly s: MissionsService) {}
  @Get() @Can('entities.read') list() {
    return this.s.entities();
  }
  @Post() @Can('entities.write') @DocBody(entitySchema) create(
    @ZBody(entitySchema) b: z.infer<typeof entitySchema>,
  ) {
    return this.s.createEntity(b);
  }
  @Put(':id') @Can('entities.write') @DocBody(entitySchema) update(
    @Id() id: string,
    @ZBody(entitySchema) b: z.infer<typeof entitySchema>,
  ) {
    return this.s.updateEntity(id, b);
  }
  @Post(':id/mandates') @Can('entities.write') @DocBody(mandateSchema) mandate(
    @Id() id: string,
    @ZBody(mandateSchema) b: z.infer<typeof mandateSchema>,
  ) {
    return this.s.createMandate(id, b);
  }
}

@ApiTags('Missions')
@Controller('missions')
class MissionsController {
  constructor(private readonly s: MissionsService) {}
  @Get() @Can('entities.read') list(@Query('status') status?: string) {
    return this.s.list(
      status
        ? z.enum(['EN_COURS', 'CLOTUREE', 'PURGEE']).catch('EN_COURS').parse(status)
        : undefined,
    );
  }
  @Post() @Can('missions.create') @DocBody(createMissionSchema) create(
    @ZBody(createMissionSchema) b: z.infer<typeof createMissionSchema>,
  ) {
    return this.s.create(b);
  }
  @Get(':id') detail(@Id() id: string) {
    return this.s.detail(id);
  }
  @Put(':id') @DocBody(updateMissionSchema) update(
    @Id() id: string,
    @ZBody(updateMissionSchema) b: z.infer<typeof updateMissionSchema>,
  ) {
    return this.s.update(id, b);
  }
  @Put(':id/members') @HttpCode(204) @DocBody(missionMemberSchema) member(
    @Id() id: string,
    @ZBody(missionMemberSchema) b: z.infer<typeof missionMemberSchema>,
  ) {
    return this.s.setMember(id, b);
  }
  @Delete(':id/members/:userId') @HttpCode(204) removeMember(
    @Id() id: string,
    @Id('userId') userId: string,
  ) {
    return this.s.removeMember(id, userId);
  }
}

@Module({
  controllers: [EntitiesController, MissionsController],
  providers: [MissionsService],
  exports: [MissionsService],
})
export class MissionsModule {}
