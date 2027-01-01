import { Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  acceptInvitationSchema,
  changePasswordSchema,
  confirmSignupSchema,
  demoEntrySchema,
  loginSchema,
  secondFactorSchema,
  selectCabinetSchema,
  signupSchema,
  totpConfirmSchema,
} from '@audit/shared';
import type { Response } from 'express';
import type { z } from 'zod';
import { config } from '../core/config';
import {
  Account,
  DocBody,
  Partial2fa,
  Public,
  RateLimit,
  SESSION_COOKIE,
  SESSION_MAX_MS,
  ZBody,
  type AuthedRequest,
} from '../core/http';
import { demoProfiles } from './demo';
import { AuthService } from './auth.service';

@ApiTags('Connexion et compte')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  private setCookie(res: Response, token: string) {
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: config().NODE_ENV === 'production',
      path: '/',
      maxAge: SESSION_MAX_MS,
    });
  }

  /** Ce que la page de connexion doit proposer : profils de la démonstration, ou lien vers elle. */
  @Get('options')
  @Public()
  options() {
    const { DEMO_MODE, DEMO_URL, SIGNUP_NOTICE } = config();
    return {
      signup: this.auth.signupOpen(),
      signupNotice: SIGNUP_NOTICE ?? null,
      demo: DEMO_MODE,
      demoUrl: DEMO_URL ?? null,
      profiles: DEMO_MODE ? demoProfiles() : [],
    };
  }
  @Post('demo')
  @HttpCode(200)
  @Public()
  @RateLimit(30)
  @DocBody(demoEntrySchema)
  async demo(
    @ZBody(demoEntrySchema) b: z.infer<typeof demoEntrySchema>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { token, step } = await this.auth.enterDemo(b.profile);
    this.setCookie(res, token);
    return { step };
  }
  @Post('login')
  @HttpCode(200)
  @Public()
  @RateLimit(10)
  @DocBody(loginSchema)
  async login(
    @ZBody(loginSchema) b: z.infer<typeof loginSchema>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { token, ...rest } = await this.auth.login(b.email, b.password);
    this.setCookie(res, token);
    return rest;
  }
  @Post('2fa/email')
  @HttpCode(204)
  @Partial2fa()
  @RateLimit(5)
  sendCode() {
    return this.auth.sendEmailCode();
  }
  @Post('2fa/verify')
  @HttpCode(200)
  @Partial2fa()
  @RateLimit(10)
  @DocBody(secondFactorSchema)
  async verify(
    @ZBody(secondFactorSchema) b: z.infer<typeof secondFactorSchema>,
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { token, ...rest } = await this.auth.verifySecondFactor(
      b.method,
      b.code,
      req.sessionStep!,
    );
    this.setCookie(res, token);
    return rest;
  }
  @Post('2fa/totp/setup')
  @HttpCode(200)
  @Partial2fa()
  @RateLimit(10)
  setup(@Req() req: AuthedRequest) {
    return this.auth.setupTotp(req.sessionStep!);
  }
  @Post('2fa/totp/confirm')
  @HttpCode(200)
  @Partial2fa()
  @RateLimit(10)
  @DocBody(totpConfirmSchema)
  async confirm(
    @ZBody(totpConfirmSchema) b: z.infer<typeof totpConfirmSchema>,
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { token, backupCodes } = await this.auth.confirmTotp(b.code, req.sessionStep!);
    if (token) this.setCookie(res, token);
    return { backupCodes };
  }
  @Post('invitation')
  @HttpCode(204)
  @Public()
  @RateLimit(10)
  @DocBody(acceptInvitationSchema)
  accept(@ZBody(acceptInvitationSchema) b: z.infer<typeof acceptInvitationSchema>) {
    return this.auth.acceptInvitation(b);
  }
  /** Réponse identique que l'adresse soit déjà connue ou non. */
  @Post('signup')
  @HttpCode(204)
  @Public()
  @RateLimit(5)
  @DocBody(signupSchema)
  signup(@ZBody(signupSchema) b: z.infer<typeof signupSchema>) {
    return this.auth.signup(b);
  }
  @Post('signup/confirm')
  @HttpCode(204)
  @Public()
  @RateLimit(10)
  @DocBody(confirmSignupSchema)
  confirmSignup(@ZBody(confirmSignupSchema) b: z.infer<typeof confirmSignupSchema>) {
    return this.auth.confirmSignup(b);
  }
  @Get('me')
  @Account()
  me() {
    return this.auth.profile();
  }
  @Post('cabinet')
  @HttpCode(204)
  @Account()
  @DocBody(selectCabinetSchema)
  select(@ZBody(selectCabinetSchema) b: z.infer<typeof selectCabinetSchema>) {
    return this.auth.selectCabinet(b.cabinetId);
  }
  @Post('password')
  @HttpCode(204)
  @Account()
  @RateLimit(5)
  @DocBody(changePasswordSchema)
  password(@ZBody(changePasswordSchema) b: z.infer<typeof changePasswordSchema>) {
    return this.auth.changePassword(b.currentPassword, b.newPassword);
  }
  @Get('sessions')
  @Account()
  sessions() {
    return this.auth.sessions();
  }
  @Post('logout')
  @HttpCode(204)
  @Partial2fa()
  async logout(@Res({ passthrough: true }) res: Response) {
    await this.auth.logout(false);
    res.clearCookie(SESSION_COOKIE, { path: '/' });
  }
  @Post('logout-all')
  @HttpCode(204)
  @Account()
  async logoutAll(@Res({ passthrough: true }) res: Response) {
    await this.auth.logout(true);
    res.clearCookie(SESSION_COOKIE, { path: '/' });
  }
}
