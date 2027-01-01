import { Controller, Get, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ApiTags } from '@nestjs/swagger';
import type { NextFunction, Request, Response } from 'express';
import { AuthModule } from './auth/auth.module';
import { CabinetsModule } from './cabinets/cabinets';
import { AuditModule } from './audit/audit';
import { BalancesModule } from './balances/balances';
import { ClosingModule } from './closing/closing';
import { DocumentsModule } from './documents/documents';
import { MissionsModule } from './missions/missions';
import { PermanentModule } from './missions/permanent';
import { ReferenceModule } from './reference/reference';
import { PdfModule } from './reports/pdf';
import { SynthesisModule } from './reports/synthesis';
import { ReviewsModule } from './reviews/reviews';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';
import { WorksheetsModule } from './worksheets/worksheets';
import { config } from './core/config';
import { requestContext } from './core/context';
import { CoreModule } from './core/core.module';
import { Db } from './core/db';
import { AuthGuard, ProblemFilter, Public, RateLimitGuard } from './core/http';

@ApiTags('Santé')
@Controller('health')
class HealthController {
  constructor(private readonly db: Db) {}
  @Get()
  @Public()
  async health() {
    await this.db.ping();
    return { status: 'ok' };
  }
}

@Module({
  imports: [
    CoreModule,
    AuthModule,
    CabinetsModule,
    AuditModule,
    BalancesModule,
    ClosingModule,
    DocumentsModule,
    MissionsModule,
    PermanentModule,
    ReferenceModule,
    PdfModule,
    SubscriptionsModule,
    SynthesisModule,
    ReviewsModule,
    WorksheetsModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: ProblemFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply((req: Request, _res: Response, next: NextFunction) =>
        requestContext.run(
          // Le journal de la démonstration est lu par tous ses visiteurs : on n'y inscrit rien sur eux.
          config().DEMO_MODE
            ? { ip: '', agent: 'Visiteur de la démonstration' }
            : { ip: req.ip ?? '', agent: String(req.headers['user-agent'] ?? '') },
          next,
        ),
      )
      .forRoutes('{*path}');
  }
}
