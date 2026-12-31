import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import type { Server } from 'node:http';
import { config } from './core/config';

// Les montants (BigInt) sortent en texte dans le JSON : aucun passage par un flottant.
(BigInt.prototype as unknown as { toJSON: () => string }).toJSON = function (this: bigint) {
  return this.toString();
};

export function configureApp(app: INestApplication) {
  // Un seul proxy devant l'API (Nginx ou Traefik) : l'adresse IP du client vient de lui.
  (app.getHttpAdapter().getInstance() as { set(k: string, v: unknown): void }).set(
    'trust proxy',
    1,
  );
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'same-origin' },
    }),
  );
  app.use(cookieParser());
  app.setGlobalPrefix('api/v1');
  app.enableShutdownHooks();
  // Plus long que le délai du proxy (60 s) : sinon Nginx ou Traefik réutilise une connexion déjà fermée (erreur 502).
  const server = app.getHttpServer() as Server;
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  if (config().NODE_ENV !== 'production') {
    const doc = new DocumentBuilder()
      .setTitle("Plateforme d'audit")
      .setDescription('API REST')
      .setVersion('1')
      .addCookieAuth('audit_session')
      .build();
    SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, doc));
  }
  return app;
}
