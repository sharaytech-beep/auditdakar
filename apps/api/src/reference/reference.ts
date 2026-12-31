import { Controller, Delete, Get, Global, HttpCode, Injectable, Module, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CycleMapper, cycleRuleSchema } from '@audit/shared';
import type { z } from 'zod';
import { actor } from '../core/context';
import { Db, type Tx } from '../core/db';
import { Can, DocBody, Id, ZBody } from '../core/http';

@Injectable()
export class ReferenceService {
  constructor(private readonly db: Db) {}
  async mapper(tx: Tx): Promise<CycleMapper> {
    const [base, own] = [
      await tx.cycleAccountRule.findMany(),
      await tx.cabinetCycleRule.findMany(),
    ];
    return new CycleMapper([...base, ...own.map((r) => ({ ...r, custom: true }))]);
  }
  cycles() {
    return this.db.tenant((tx) => tx.auditCycle.findMany({ orderBy: { position: 'asc' } }));
  }
  all() {
    return this.db.tenant(async (tx) => ({
      cycles: await tx.auditCycle.findMany({ orderBy: { position: 'asc' } }),
      rules: await tx.cycleAccountRule.findMany({ orderBy: { prefix: 'asc' } }),
      ownRules: await tx.cabinetCycleRule.findMany({ orderBy: { prefix: 'asc' } }),
      accounts: await tx.chartAccount.findMany({ orderBy: { number: 'asc' } }),
      templates: await tx.workpaperTemplate.findMany({ orderBy: { position: 'asc' } }),
    }));
  }
  setRule(r: z.infer<typeof cycleRuleSchema>) {
    const cabinetId = actor().cabinetId;
    return this.db.tenant((tx) =>
      tx.cabinetCycleRule.upsert({
        where: { cabinetId_prefix: { cabinetId, prefix: r.prefix } },
        create: { cabinetId, ...r },
        update: { cycleCode: r.cycleCode },
      }),
    );
  }
  async removeRule(id: string) {
    await this.db.tenant((tx) => tx.cabinetCycleRule.delete({ where: { id } }));
  }
}

@ApiTags('Référentiel SYSCOHADA')
@Controller('reference')
class ReferenceController {
  constructor(private readonly s: ReferenceService) {}
  @Get() all() {
    return this.s.all();
  }
  @Get('cycles') cycles() {
    return this.s.cycles();
  }
  @Put('rules') @Can('reference.manage') @DocBody(cycleRuleSchema) set(
    @ZBody(cycleRuleSchema) b: z.infer<typeof cycleRuleSchema>,
  ) {
    return this.s.setRule(b);
  }
  @Delete('rules/:id') @HttpCode(204) @Can('reference.manage') remove(@Id() id: string) {
    return this.s.removeRule(id);
  }
}
@Global()
@Module({
  controllers: [ReferenceController],
  providers: [ReferenceService],
  exports: [ReferenceService],
})
export class ReferenceModule {}
