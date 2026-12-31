import { Controller, Get, Injectable, Module, NotFoundException, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { permanentItemSchema } from '@audit/shared';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import { actor } from '../core/context';
import { Db } from '../core/db';
import { conflict, DocBody, Id, ZBody } from '../core/http';
import { day, missionAccess, userNames } from './access';

type Item = z.infer<typeof permanentItemSchema>;
const EXPIRY_WARNING_MS = 60 * 86_400_000;

/** Rattaché à l'entité auditée, consulté et complété depuis n'importe laquelle de ses missions. */
@Injectable()
export class PermanentService {
  constructor(private readonly db: Db) {}
  list(missionId: string) {
    return this.db.tenant(async (tx) => {
      const { mission } = await missionAccess(tx, missionId);
      const items = await tx.permanentItem.findMany({
        where: { entityId: mission.entityId },
        orderBy: [{ section: 'asc' }, { title: 'asc' }, { version: 'desc' }],
      });
      const names = await userNames(
        tx,
        items.map((i) => i.createdBy),
      );
      const documents = await tx.document.findMany({
        where: { permanentItemId: { in: items.map((i) => i.id) }, deletedAt: null },
        select: {
          id: true,
          name: true,
          status: true,
          permanentItemId: true,
          version: true,
          size: true,
        },
      });
      const view = items.map((i) => ({
        ...i,
        author: names[i.createdBy],
        documents: documents.filter((d) => d.permanentItemId === i.id),
      }));
      const limit = Date.now() + EXPIRY_WARNING_MS;
      return view
        .filter((i) => i.isCurrent)
        .map((i) => ({
          ...i,
          expiry: !i.validUntil
            ? null
            : i.validUntil.getTime() < Date.now()
              ? 'EXPIRE'
              : i.validUntil.getTime() < limit
                ? 'BIENTOT'
                : null,
          history: view.filter((h) => h.lineageId === i.lineageId && !h.isCurrent),
        }));
    });
  }
  private data(b: Item) {
    return {
      ...b,
      documentDate: day(b.documentDate),
      validFrom: day(b.validFrom),
      validUntil: day(b.validUntil),
      createdBy: actor().userId,
      cabinetId: actor().cabinetId,
    };
  }
  create(missionId: string, b: Item) {
    return this.db.tenant(async (tx) => {
      const { mission } = await missionAccess(tx, missionId, 'worksheet.write');
      return tx.permanentItem.create({
        data: { ...this.data(b), entityId: mission.entityId, lineageId: randomUUID() },
      });
    });
  }
  /** Nouvelle version : l'ancienne reste consultable. */
  revise(missionId: string, itemId: string, b: Item) {
    return this.db.tenant(async (tx) => {
      const { mission } = await missionAccess(tx, missionId, 'worksheet.write');
      const old = await tx.permanentItem.findFirst({
        where: { id: itemId, entityId: mission.entityId },
      });
      if (!old) throw new NotFoundException();
      const { count } = await tx.permanentItem.updateMany({
        where: { id: itemId, isCurrent: true },
        data: { isCurrent: false },
      });
      if (!count) throw conflict('VERSION_ANCIENNE', 'Une version plus récente existe déjà');
      return tx.permanentItem.create({
        data: {
          ...this.data(b),
          entityId: mission.entityId,
          lineageId: old.lineageId,
          version: old.version + 1,
        },
      });
    });
  }
}

@ApiTags('Dossier permanent')
@Controller('missions/:id/permanent')
class PermanentController {
  constructor(private readonly s: PermanentService) {}
  @Get() list(@Id() id: string) {
    return this.s.list(id);
  }
  @Post() @DocBody(permanentItemSchema) create(
    @Id() id: string,
    @ZBody(permanentItemSchema) b: Item,
  ) {
    return this.s.create(id, b);
  }
  @Put(':itemId') @DocBody(permanentItemSchema) revise(
    @Id() id: string,
    @Id('itemId') itemId: string,
    @ZBody(permanentItemSchema) b: Item,
  ) {
    return this.s.revise(id, itemId, b);
  }
}
@Module({
  controllers: [PermanentController],
  providers: [PermanentService],
  exports: [PermanentService],
})
export class PermanentModule {}
