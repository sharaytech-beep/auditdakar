// Commandes du serveur : node dist/cli/main.js <referentiel | super-admin | reinitialiser-2fa | demo> [arguments]
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { hashPassword } from '../auth/passwords';
import { config } from '../core/config';
import { requestContext } from '../core/context';
import { randomToken } from '../core/crypto';
import { auditEvent, Db } from '../core/db';
import { seedDemo } from './demo';
import { loadReference } from './reference';

const say = (s: string) => process.stdout.write(`${s}\n`);
const temporaryPassword = () => `${randomToken().slice(0, 16)}-${randomToken().slice(0, 4)}`;

async function main() {
  const [command, arg, ...rest] = process.argv.slice(2);
  config();
  if (command === 'referentiel') {
    const url = process.env.DATABASE_MIGRATOR_URL;
    if (!url) throw new Error('DATABASE_MIGRATOR_URL est absent');
    const r = await loadReference(url);
    return say(
      `Référentiel chargé : ${r.cycles} cycles, ${r.accounts} comptes, ${r.templates} trames.`,
    );
  }
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    await requestContext.run({ ip: 'serveur', agent: 'ligne de commande' }, async () => {
      const db = app.get(Db);
      const email = arg?.trim().toLowerCase();
      if (command === 'demo') return say(await seedDemo(app));
      if (!email?.includes('@'))
        throw new Error(
          'Usage : main.js super-admin <e-mail> [Nom complet] | reinitialiser-2fa <e-mail> | referentiel | demo',
        );
      if (command === 'super-admin') {
        const password = temporaryPassword();
        const passwordHash = await hashPassword(password);
        await db.auth(async (tx) => {
          if (await tx.user.findUnique({ where: { email } }))
            throw new Error('Un compte existe déjà avec cette adresse.');
          const u = await tx.user.create({
            data: {
              email,
              fullName: rest.join(' ') || 'Super administrateur',
              passwordHash,
              isPlatformAdmin: true,
              mustChangePassword: true,
            },
          });
          await auditEvent(tx, 'compte.super_admin', { type: 'users', id: u.id });
        });
        return say(
          `Compte créé : ${email}\nMot de passe temporaire (affiché une seule fois) : ${password}\nÀ la première connexion : application Authenticator, puis nouveau mot de passe.`,
        );
      }
      if (command === 'reinitialiser-2fa') {
        await db.auth(async (tx) => {
          const u = await tx.user.update({
            where: { email },
            data: {
              totpEnabled: false,
              totpSecret: null,
              totpLastStep: 0,
              emailCodeEnabled: false,
            },
          });
          await tx.backupCode.deleteMany({ where: { userId: u.id } });
          await tx.session.deleteMany({ where: { userId: u.id } });
          await auditEvent(
            tx,
            'deux_fa.reinitialisation',
            { type: 'users', id: u.id },
            { par: 'ligne de commande' },
          );
        });
        return say('Double authentification réinitialisée ; toutes les sessions sont fermées.');
      }
      throw new Error(`Commande inconnue : ${command}`);
    });
  } finally {
    await app.close();
  }
}
main().catch((e: unknown) => {
  process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
  process.exitCode = 1;
});
