# API (NestJS). Construire depuis la RACINE du monorepo : docker build -f apps/api/Dockerfile .
# La même image applique les migrations (service « migrate ») et lance les commandes du serveur (dist/cli/main.js).
FROM node:22-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable
WORKDIR /app

FROM base AS construction
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile --filter "@audit/api..." --filter audit-saas
RUN pnpm turbo run build --filter "@audit/api..."
RUN pnpm --filter @audit/api deploy --prod --legacy /out \
  && cp -r apps/api/dist /out/dist && cp -r data /out/data \
  && cd /out && node node_modules/prisma/build/index.js generate

FROM base AS execution
# Chromium produit les PDF .
RUN apt-get update && apt-get install -y --no-install-recommends chromium fonts-liberation \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production PORT=4000 PDF_CHROMIUM_PATH=/usr/bin/chromium
COPY --from=construction --chown=node:node /out /app
USER node
EXPOSE 4000
CMD ["node", "dist/main.js"]
