import {
  Controller,
  Get,
  HttpCode,
  Module,
  Param,
  Post,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import {
  CABINET_DOCUMENT_KINDS,
  cabinetSubscriptionSchema,
  paymentDecisionSchema,
  paymentSchema,
  planSchema,
  platformSettingsSchema,
  registrationDecisionSchema,
  registrationSchema,
  type CabinetDocumentKind,
} from '@audit/shared';
import type { z } from 'zod';
import {
  badRequest,
  BeforeActivation,
  Can,
  DocBody,
  Id,
  PlatformOnly,
  Public,
  RateLimit,
  WhenExpired,
  ZBody,
} from '../core/http';
import { Notices } from './notices';
import { MAX_DOCUMENT, RegistrationService } from './registration';
import { Reminders } from './reminders';
import { SubscriptionsService } from './subscriptions';

@ApiTags('Abonnement')
@Controller('plans')
class PlansController {
  constructor(private readonly s: SubscriptionsService) {}
  /** Grille tarifaire de la page d'accueil. */
  @Get() @Public() list() {
    return this.s.plans();
  }
}

@ApiTags("Dossier d'inscription du cabinet")
@BeforeActivation()
@Can('cabinet.manage')
@Controller('cabinet/registration')
class RegistrationController {
  constructor(private readonly s: RegistrationService) {}
  @Get() get() {
    return this.s.get();
  }
  @Put() @HttpCode(204) @DocBody(registrationSchema) save(
    @ZBody(registrationSchema) b: z.infer<typeof registrationSchema>,
  ) {
    return this.s.save(b);
  }
  @Put('documents/:kind')
  @HttpCode(204)
  @RateLimit(20)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_DOCUMENT, files: 1 } }))
  upload(
    @Param('kind') kind: string,
    @UploadedFile() file?: { buffer: Buffer; originalname: string },
  ) {
    if (!file || !CABINET_DOCUMENT_KINDS.includes(kind as CabinetDocumentKind))
      throw badRequest('TYPE', 'Document attendu : PDF, PNG ou JPEG');
    // Les noms accentués arrivent en latin1.
    const name = Buffer.from(file.originalname, 'latin1').toString('utf8').slice(0, 200);
    return this.s.upload(kind as CabinetDocumentKind, name, file.buffer);
  }
  @Post('submit') @HttpCode(204) @RateLimit(10) submit() {
    return this.s.submit();
  }
}

@ApiTags('Abonnement')
@Can('cabinet.manage')
@Controller('subscription')
class SubscriptionController {
  constructor(private readonly s: SubscriptionsService) {}
  @Get() current() {
    return this.s.current();
  }
  @Post('payments') @HttpCode(204) @WhenExpired() @RateLimit(10) @DocBody(paymentSchema) declare(
    @ZBody(paymentSchema) b: z.infer<typeof paymentSchema>,
  ) {
    return this.s.declare(b);
  }
}

@ApiTags('Administration de la plateforme')
@PlatformOnly()
@Controller('platform')
class PlatformSubscriptionsController {
  constructor(private readonly s: SubscriptionsService) {}
  @Get('plans') plans() {
    return this.s.plans(true);
  }
  @Put('plans/:id') @DocBody(planSchema) savePlan(
    @Param('id') id: string,
    @ZBody(planSchema) b: z.infer<typeof planSchema>,
  ) {
    return this.s.savePlan(id, b);
  }
  @Get('settings') settings() {
    return this.s.settings();
  }
  @Put('settings') @HttpCode(204) @DocBody(platformSettingsSchema) saveSettings(
    @ZBody(platformSettingsSchema) b: z.infer<typeof platformSettingsSchema>,
  ) {
    return this.s.saveSettings(b);
  }
  @Get('cabinets/:id') detail(@Id() id: string) {
    return this.s.detail(id);
  }
  @Post('cabinets/:id/documents/:documentId/link') @HttpCode(200) link(
    @Id() id: string,
    @Id('documentId') documentId: string,
  ) {
    return this.s.documentLink(id, documentId);
  }
  @Post('cabinets/:id/decision') @HttpCode(204) @DocBody(registrationDecisionSchema) decide(
    @Id() id: string,
    @ZBody(registrationDecisionSchema) b: z.infer<typeof registrationDecisionSchema>,
  ) {
    return this.s.decide(id, b);
  }
  @Put('cabinets/:id/subscription') @HttpCode(204) @DocBody(cabinetSubscriptionSchema) set(
    @Id() id: string,
    @ZBody(cabinetSubscriptionSchema) b: z.infer<typeof cabinetSubscriptionSchema>,
  ) {
    return this.s.setSubscription(id, b);
  }
  @Post('payments/:id/decision') @HttpCode(204) @DocBody(paymentDecisionSchema) payment(
    @Id() id: string,
    @ZBody(paymentDecisionSchema) b: z.infer<typeof paymentDecisionSchema>,
  ) {
    return this.s.decidePayment(id, b);
  }
}

@Module({
  controllers: [
    PlansController,
    RegistrationController,
    SubscriptionController,
    PlatformSubscriptionsController,
  ],
  providers: [Notices, RegistrationService, SubscriptionsService, Reminders],
  exports: [Reminders],
})
export class SubscriptionsModule {}
