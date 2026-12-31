# Décisions — Plateforme SaaS d'Audit

| # | Date | Décision | Raison |
|---|---|---|---|
| D01 | 2026-12-31 | Monorepo pnpm + Turborepo : Next.js 15 (web) + **NestJS** (API OpenAPI) + package partagé | Stack exigée par le CCTP ; types et règles partagés entre web et API |
| D02 | 2026-12-31 | PostgreSQL 16 + Prisma, **SQL brut** pour RLS et triggers | Prisma ne gère pas les politiques RLS ni les triggers |
| D03 | 2026-12-31 | Isolation par **RLS** avec `set_config` transactionnel, rôle `app_user` sans BYPASSRLS, test d'isolation obligatoire par table | Exigence CCTP §4 ; défense en profondeur même en cas de bug applicatif |
| D04 | 2026-12-31 | Piste d'audit par **triggers** + table en ajout seul + **chaînage d'empreintes** | ISA 230 ; prouver qu'aucune ligne n'a été modifiée ou supprimée |
| D05 | 2026-12-31 | MinIO SSE + URLs signées ≤ 15 min + ClamAV | CCTP §4 ; pièces confidentielles (secret professionnel) |
| D06 | 2026-12-31 | Sessions côté serveur + argon2id + 2FA TOTP/e-mail obligatoire | CCTP §3.1 ; révocation immédiate possible |
| D07 | 2026-12-31 | BullMQ + Redis pour imports, PDF, exports | Traitements longs hors requête HTTP |
| D08 | 2026-12-31 | PDF par Playwright (HTML → PDF) | Mise en page fidèle aux écrans, même technologie que le web |
| D09 | 2026-12-31 | Cycles, trames et questionnaires = **données de référentiel** | Le prototype fait foi ; personnalisation par cabinet sans code |
| D10 | 2026-12-31 | Docker Compose, Nginx, UFW, Fail2ban, sauvegardes GPG ; variante on-premise | CCTP §2 et §4 |
| D11 | 2026-12-31 | Comportement repris du prototype, **jamais son code** | Exigence explicite du client |
| D12 | 2026-12-31 | Même outillage qu'EDUCORE : Node 22, pnpm 10, Prettier, limite mémoire Node, autorisations Claude Code ; au module 01, reprendre aussi ses réglages Turborepo, ESLint, TypeScript, Husky et CI (vérifications) | Configuration déjà éprouvée. Restent propres à ce projet, car imposés par le CCTP : MinIO, Docker Compose + Nginx à Dakar, Jest/Supertest pour l'API |
| D13 | 2026-12-31 | Super admin de la plateforme : 2FA par application **Authenticator (TOTP) uniquement** ; les autres utilisateurs gardent le choix TOTP ou e-mail | Compte le plus sensible : une boîte e-mail piratée ne doit pas suffire pour y entrer |
| D14 | 2026-12-31 | Démonstration en ligne avec la chaîne d'EDUCORE (GitHub Actions, Docker Hub, Kubernetes/Traefik), données fictives ; production à Dakar en Docker Compose + Nginx | Montrer l'avancement en ligne avec une méthode éprouvée, sans déroger au CCTP (hébergement à Dakar, loi 2008-12, secret professionnel) |
