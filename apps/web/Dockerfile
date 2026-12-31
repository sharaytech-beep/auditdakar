# Site (Next.js). Construire depuis la RACINE du monorepo : docker build -f apps/web/Dockerfile .
# Le navigateur appelle l'API sur le même domaine (/api, routé par Nginx ou Traefik) : aucune adresse n'est figée ici.
FROM node:22-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /app

FROM base AS construction
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile --filter "@audit/web..." --filter audit-saas
RUN STANDALONE=1 pnpm turbo run build --filter "@audit/web..." --env-mode=loose

FROM node:22-slim AS execution
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
COPY --from=construction --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=construction --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
