import {
  applyDecorators,
  ArgumentsHost,
  BadRequestException,
  Body,
  CanActivate,
  Catch,
  ConflictException,
  ExceptionFilter,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  Param,
  ParseUUIDPipe,
  PipeTransform,
  Query,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiBody } from '@nestjs/swagger';
import { can, subscriptionState, type GlobalPermission } from '@audit/shared';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { sha256 } from './crypto';
import { requestContext, type Actor } from './context';
import { Db } from './db';

// --- Validation Zod
class ZodPipe implements PipeTransform {
  constructor(private readonly schema: z.ZodType) {}
  transform(value: unknown) {
    const r = this.schema.safeParse(value ?? {});
    if (r.success) return r.data;
    throw new BadRequestException({
      code: 'VALIDATION',
      message: r.error.issues[0]?.message ?? 'Données invalides',
      details: r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
}
export const ZBody = (schema: z.ZodType) => Body(new ZodPipe(schema));
export const ZQuery = (schema: z.ZodType) => Query(new ZodPipe(schema));
export const Id = (name = 'id') => Param(name, new ParseUUIDPipe());
/** Documente le corps attendu dans Swagger à partir du schéma Zod. */
export const DocBody = (schema: z.ZodType) =>
  ApiBody({
    schema: z.toJSONSchema(schema, {
      io: 'input',
      unrepresentable: 'any',
      target: 'openapi-3.0',
    }) as object,
  });

// --- Accès
type Access = 'public' | 'partial' | 'account' | 'platform' | 'cabinet';
const ACCESS = 'access';
const PERMISSION = 'permission';
const LIMIT = 'limit';
const PENDING = 'pending';
const EXPIRED = 'expired';
export const Public = () => SetMetadata(ACCESS, 'public' satisfies Access);
/** Mot de passe vérifié, second facteur encore attendu. */
export const Partial2fa = () => SetMetadata(ACCESS, 'partial' satisfies Access);
/** Session complète, cabinet pas forcément choisi. */
export const Account = () => SetMetadata(ACCESS, 'account' satisfies Access);
export const PlatformOnly = () => SetMetadata(ACCESS, 'platform' satisfies Access);
export const Can = (p: GlobalPermission) => applyDecorators(SetMetadata(PERMISSION, p));
/** Ouvert au cabinet inscrit qui n'est pas encore activé. */
export const BeforeActivation = () => SetMetadata(PENDING, true);
/** Écriture permise même en lecture seule : consulter, exporter et payer restent toujours possibles. */
export const WhenExpired = () => SetMetadata(EXPIRED, true);
/** Limite de débit propre à une route, par adresse IP et par minute. */
export const RateLimit = (perMinute: number) => SetMetadata(LIMIT, perMinute);

export const SESSION_COOKIE = 'audit_session';
export const SESSION_IDLE_MS = 8 * 3600_000;
export const SESSION_MAX_MS = 24 * 3600_000;
export type AuthedRequest = Request & { sessionStep?: string };

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly hits = new Map<string, { count: number; reset: number }>();
  constructor(private readonly reflector: Reflector) {}
  canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<Request>();
    const own = this.reflector.get<number>(LIMIT, ctx.getHandler());
    // Large : tout un cabinet partage souvent la même adresse IP. Les routes sensibles ont leur propre limite.
    this.hit(`all:${req.ip}`, 3000);
    if (own) this.hit(`${ctx.getClass().name}.${ctx.getHandler().name}:${req.ip}`, own);
    return true;
  }
  private hit(key: string, max: number) {
    const now = Date.now();
    if (this.hits.size > 20_000)
      for (const [k, v] of this.hits) if (v.reset < now) this.hits.delete(k);
    const h = this.hits.get(key);
    if (!h || h.reset < now) this.hits.set(key, { count: 1, reset: now + 60_000 });
    else if (++h.count > max)
      throw new HttpException(
        { code: 'TROP_DE_REQUETES', message: 'Trop de requêtes, réessayez dans une minute' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
  }
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly db: Db,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const targets = [ctx.getHandler(), ctx.getClass()];
    const access = this.reflector.getAllAndOverride<Access>(ACCESS, targets) ?? 'cabinet';
    // CSRF : en plus de SameSite=strict, toute écriture exige un en-tête qu'un autre site ne peut pas envoyer.
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      req.headers['x-requested-with'] !== 'audit' &&
      !req.path.includes('/files/')
    )
      throw new ForbiddenException({ code: 'CSRF', message: 'En-tête de sécurité manquant' });
    if (access === 'public') return true;

    const token = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE];
    const found = token ? await this.loadSession(token) : null;
    if (!found)
      throw new UnauthorizedException({
        code: 'NON_CONNECTE',
        message: 'Connectez-vous pour continuer',
      });
    requestContext.getStore()!.actor = found.actor;
    req.sessionStep = found.step;
    if (access === 'partial') return true;
    if (found.step !== 'FULL')
      throw new UnauthorizedException({
        code: 'SECOND_FACTEUR',
        message: 'Double authentification requise',
      });
    if (access === 'account') return true;
    if (found.mustChangePassword)
      throw new ForbiddenException({
        code: 'MOT_DE_PASSE_A_CHANGER',
        message: 'Choisissez un nouveau mot de passe',
      });
    if (access === 'platform') {
      if (!found.actor.isPlatformAdmin)
        throw new ForbiddenException({ code: 'INTERDIT', message: 'Action non autorisée' });
      return true;
    }
    if (!found.actor.cabinetId || !found.actor.role)
      throw new ForbiddenException({ code: 'CABINET_REQUIS', message: 'Choisissez un cabinet' });
    const pending = this.reflector.getAllAndOverride<boolean>(PENDING, targets);
    if (found.cabinet!.status !== 'ACTIF' && !pending)
      throw new ForbiddenException({
        code: 'CABINET_EN_ATTENTE',
        message: "Votre cabinet n'est pas encore activé",
      });
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      !pending &&
      !this.reflector.getAllAndOverride<boolean>(EXPIRED, targets) &&
      subscriptionState(found.cabinet!).state === 'LECTURE_SEULE'
    )
      throw new ForbiddenException({
        code: 'ABONNEMENT_ECHU',
        message: 'Abonnement échu : vos dossiers sont en lecture seule',
      });
    const permission = this.reflector.getAllAndOverride<GlobalPermission>(PERMISSION, targets);
    if (permission && !can(found.actor.role, permission, found.actor.admin))
      throw new ForbiddenException({
        code: 'INTERDIT',
        message: 'Votre rôle ne permet pas cette action',
      });
    return true;
  }

  private loadSession(token: string) {
    return this.db.auth(async (tx) => {
      const s = await tx.session.findUnique({
        where: { tokenHash: sha256(token) },
        include: { user: true },
      });
      const now = Date.now();
      if (
        !s ||
        !s.user.active ||
        s.expiresAt.getTime() < now ||
        s.lastSeenAt.getTime() + SESSION_IDLE_MS < now
      )
        return null;
      if (now - s.lastSeenAt.getTime() > 60_000)
        await tx.session.update({ where: { id: s.id }, data: { lastSeenAt: new Date() } });
      const member = s.cabinetId
        ? await tx.cabinetMember.findFirst({
            where: {
              cabinetId: s.cabinetId,
              userId: s.userId,
              active: true,
              cabinet: { suspended: false },
            },
            include: { cabinet: true },
          })
        : null;
      const a: Actor = {
        userId: s.userId,
        sessionId: s.id,
        cabinetId: member?.cabinetId ?? null,
        role: (member?.role as Actor['role']) ?? null,
        admin: member?.admin ?? false,
        isPlatformAdmin: s.user.isPlatformAdmin,
      };
      return {
        actor: a,
        cabinet: member?.cabinet,
        step: s.step,
        mustChangePassword: s.user.mustChangePassword,
      };
    });
  }
}

/** Erreurs au format Problem Details (RFC 9457), message en français, sans détail technique. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly log = new Logger('Erreur');
  catch(e: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const ex = this.normalize(e);
    const status = ex?.getStatus() ?? 500;
    if (!ex) this.log.error(e instanceof Error ? e.stack : String(e));
    const body = ex?.getResponse();
    const b = (typeof body === 'object' ? body : {}) as {
      code?: string;
      message?: string | string[];
      details?: unknown;
    };
    const known: Record<number, string> = {
      404: 'Élément introuvable',
      400: 'Requête invalide',
      413: 'Fichier trop volumineux',
    };
    res
      .status(status)
      .type('application/problem+json')
      .json({
        type: 'about:blank',
        status,
        code: b.code ?? `HTTP_${status}`,
        title: b.code ? b.message : (known[status] ?? 'Une erreur est survenue, réessayez'),
        ...(b.details ? { details: b.details } : {}),
      });
  }
  private normalize(e: unknown): HttpException | null {
    if (e instanceof HttpException) return e;
    const text = e instanceof Error ? e.message : '';
    if (text.includes('FEUILLE_VERROUILLEE'))
      return new ConflictException({
        code: 'FEUILLE_VERROUILLEE',
        message: 'Feuille verrouillée par le dernier visa',
      });
    if (text.includes('MISSION_CLOTUREE'))
      return new ConflictException({
        code: 'MISSION_CLOTUREE',
        message: 'Mission clôturée : lecture seule',
      });
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === 'P2002')
        return new ConflictException({ code: 'DOUBLON', message: 'Cet élément existe déjà' });
      if (e.code === 'P2025') return new HttpException({}, 404);
    }
    return null;
  }
}
export const conflict = (code: string, message: string, details?: unknown) =>
  new ConflictException({ code, message, details });
export const forbidden = (message = 'Action non autorisée') =>
  new ForbiddenException({ code: 'INTERDIT', message });
export const badRequest = (code: string, message: string, details?: unknown) =>
  new BadRequestException({ code, message, details });
