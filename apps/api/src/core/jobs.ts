import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { Queue, Worker, type ConnectionOptions } from 'bullmq';
import { config } from './config';
import { actor, context, requestContext, type RequestContext } from './context';
import { Db, type Tx } from './db';

type Handler = (
  payload: never,
  job: { id: string; missionId: string | null },
) => Promise<Prisma.InputJsonValue | void>;
interface Envelope {
  jobId: string;
  ctx: RequestContext;
}

/** Erreur dont le message peut être montré à l'utilisateur. */
export class JobError extends Error {}

/**
 * Traitements longs. L'état fait foi dans la table jobs (soumise à la RLS) ; BullMQ ne transporte que l'identifiant.
 * Sans REDIS_URL (PC sans Docker, tests), la tâche s'exécute dans le même processus.
 */
@Injectable()
export class Jobs implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Tâches');
  private readonly handlers = new Map<string, Handler>();
  private readonly running = new Set<Promise<void>>();
  private queue?: Queue;
  private worker?: Worker;

  constructor(private readonly db: Db) {}

  register(type: string, handler: Handler) {
    this.handlers.set(type, handler);
  }

  onModuleInit() {
    const url = config().REDIS_URL;
    if (!url) return;
    const u = new URL(url);
    const connection: ConnectionOptions = {
      host: u.hostname,
      port: Number(u.port || 6379),
      password: decodeURIComponent(u.password) || undefined,
      maxRetriesPerRequest: null,
    };
    this.queue = new Queue('default', { connection });
    this.worker = new Worker<Envelope>('default', (j) => this.execute(j.data), {
      connection,
      concurrency: 2,
    });
    this.worker.on('error', (e) => this.log.error(e.message));
  }
  async onModuleDestroy() {
    await this.worker?.close();
    await this.queue?.close();
    await Promise.all(this.running);
  }
  /** Attend la fin des tâches en cours (tests et ligne de commande). */
  async idle() {
    while (this.running.size) await Promise.all(this.running);
    while (await this.queue?.getJobCountByTypes('active', 'waiting'))
      await new Promise((r) => setTimeout(r, 200));
  }

  create(tx: Tx, type: string, payload: Prisma.InputJsonValue, missionId?: string | null) {
    return tx.job.create({
      data: { cabinetId: actor().cabinetId, type, payload, missionId, createdBy: actor().userId },
    });
  }
  /** À appeler APRÈS la fin de la transaction qui a créé la tâche. */
  async dispatch(jobId: string) {
    const { ip, agent, actor: a } = context();
    const envelope: Envelope = { jobId, ctx: { ip, agent, actor: a } };
    if (this.queue) {
      await this.queue.add('job', envelope, { removeOnComplete: true, removeOnFail: 100 });
      return;
    }
    const p = this.execute(envelope).finally(() => this.running.delete(p));
    this.running.add(p);
  }

  private execute({ jobId, ctx }: Envelope): Promise<void> {
    return requestContext.run(ctx, async () => {
      // Prise en charge unique : une tâche déjà commencée n'est jamais rejouée.
      const taken = await this.db.tenant((tx) =>
        tx.job.updateMany({
          where: { id: jobId, status: 'EN_ATTENTE' },
          data: { status: 'EN_COURS' },
        }),
      );
      if (!taken.count) return;
      const job = await this.db.tenant((tx) => tx.job.findUniqueOrThrow({ where: { id: jobId } }));
      try {
        const result = await this.handlers.get(job.type)!(job.payload as never, {
          id: job.id,
          missionId: job.missionId,
        });
        await this.db.tenant((tx) =>
          tx.job.update({
            where: { id: jobId },
            data: { status: 'TERMINEE', result: result ?? {}, finishedAt: new Date() },
          }),
        );
      } catch (e) {
        if (!(e instanceof JobError)) this.log.error(e instanceof Error ? e.stack : String(e));
        const error = e instanceof JobError ? e.message : 'Le traitement a échoué';
        await this.db.tenant((tx) =>
          tx.job.update({
            where: { id: jobId },
            data: { status: 'ECHEC', error, finishedAt: new Date() },
          }),
        );
      }
    });
  }
}
