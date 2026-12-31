// Commandes du serveur : node dist/cli/main.js <referentiel | super-admin | mot-de-passe | reinitialiser-2fa | changer-email | tester-email | demo | retirer-demo> [arguments]
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { z } from 'zod';
import { AppModule } from '../app.module';
import { hashPassword } from '../auth/passwords';
import { config } from '../core/config';
import { requestContext } from '../core/context';
import { randomToken } from '../core/crypto';
import { auditEvent, Db } from '../core/db';
import { Mailer } from '../core/mail';
import { retireDemo, seedDemo } from './demo';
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
      if (command === 'retirer-demo') return say(await retireDemo(app));
      if (!email?.includes('@'))
        throw new Error(
          'Usage : main.js super-admin <e-mail> [Nom complet] | mot-de-passe <e-mail> | reinitialiser-2fa <e-mail> | changer-email <ancien> <nouveau> | tester-email <e-mail> | referentiel | demo | retirer-demo',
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
      if (command === 'mot-de-passe') {
        const password = temporaryPassword();
        const passwordHash = await hashPassword(password);
        await db.auth(async (tx) => {
          const u = await tx.user.findUnique({ where: { email } });
          if (!u) throw new Error(`Aucun compte avec l'adresse ${email}.`);
          await tx.user.update({
            where: { id: u.id },
            data: { passwordHash, mustChangePassword: true, failedAttempts: 0, lockedUntil: null },
          });
          await tx.session.deleteMany({ where: { userId: u.id } });
          await auditEvent(
            tx,
            'compte.mot_de_passe',
            { type: 'users', id: u.id },
            { par: 'ligne de commande' },
          );
        });
        return say(
          `Mot de passe temporaire (affiché une seule fois) : ${password}\nIl sera à changer dès la connexion. La double authentification reste inchangée.`,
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
      if (command === 'tester-email') {
        await app
          .get(Mailer)
          .send(email, "Essai d'envoi", "Les e-mails de la plateforme d'audit fonctionnent.");
        return say(`E-mail d'essai envoyé à ${email}.`);
      }
      if (command === 'changer-email') {
        const next = rest[0]?.trim().toLowerCase() ?? '';
        if (!z.email().safeParse(next).success) throw new Error(`Adresse invalide : ${next}`);
        await db.auth(async (tx) => {
          const u = await tx.user.findUnique({ where: { email } });
          if (!u) throw new Error(`Aucun compte avec l'adresse ${email}.`);
          if (await tx.user.findUnique({ where: { email: next } }))
            throw new Error(`Un autre compte utilise déjà ${next}.`);
          await tx.user.update({ where: { id: u.id }, data: { email: next } });
          // Un code envoyé à l'ancienne adresse et les sessions ouvertes ne valent plus rien.
          await tx.loginCode.deleteMany({ where: { userId: u.id } });
          await tx.session.deleteMany({ where: { userId: u.id } });
          await auditEvent(
            tx,
            'compte.email',
            { type: 'users', id: u.id },
            { par: 'ligne de commande' },
          );
        });
        return say(`Adresse changée : ${email} devient ${next}.`);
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
