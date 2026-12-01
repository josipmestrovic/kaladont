# syntax=docker/dockerfile:1

FROM node:22-alpine AS builder

WORKDIR /app
ENV CI=true

RUN corepack enable && corepack prepare pnpm@9.15.9 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json eslint.config.js ./
COPY aplikacije/web/package.json aplikacije/web/package.json
COPY aplikacije/posluzitelj/package.json aplikacije/posluzitelj/package.json
COPY paketi/zajednicko/package.json paketi/zajednicko/package.json
COPY skripte/uvoz-rjecnika/package.json skripte/uvoz-rjecnika/package.json
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build
RUN pnpm --filter uvoz-rjecnika build
RUN pnpm deploy --filter posluzitelj --prod /runtime
RUN pnpm deploy --filter uvoz-rjecnika --prod /uvoz-runtime

FROM node:22-alpine AS runtime

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HRLEX_PODACI_DIR=/tmp/kaladont-hrlex
ENV AVATAR_DIJELOVI_DIR=/app/avatar-dijelovi
ENV AVATARI_GENERIRANI_DIR=/app/podaci/avatari-generirani

RUN addgroup -S kaladont \
  && adduser -S --ingroup kaladont kaladont

COPY --from=builder --chown=kaladont:kaladont /runtime ./
COPY --from=builder --chown=kaladont:kaladont /app/aplikacije/posluzitelj/dist ./dist
COPY --from=builder --chown=kaladont:kaladont /app/aplikacije/posluzitelj/src/baza/migracije ./src/baza/migracije
COPY --from=builder --chown=kaladont:kaladont /app/aplikacije/posluzitelj/drizzle.config.ts ./drizzle.config.ts
COPY --from=builder --chown=kaladont:kaladont /app/aplikacije/web/build /app/web/build
COPY --from=builder --chown=kaladont:kaladont /uvoz-runtime /app/alati/uvoz-rjecnika
COPY --from=builder --chown=kaladont:kaladont /app/skripte/uvoz-rjecnika/dist /app/alati/uvoz-rjecnika/dist
COPY --from=builder --chown=kaladont:kaladont /app/aplikacije/web/static/avatari/dijelovi /app/avatar-dijelovi

RUN mkdir -p /app/podaci/avatari-generirani \
  && chown -R kaladont:kaladont /app/podaci

# Runtime koristi samo `node dist/index.js`. Ukloni globalni npm (cross-spawn 7.0.6
# u node:alpine imageu — CVE-2026-137199) da Trivy CRITICAL gate ne pada na base image.
USER root
RUN rm -rf /usr/local/lib/node_modules/npm \
  && rm -f /usr/local/bin/npm /usr/local/bin/npx
USER kaladont

LABEL org.opencontainers.image.title="Kaladont"
LABEL org.opencontainers.image.description="Hrvatska višeigračka igra riječi"
LABEL org.opencontainers.image.source="https://github.com/josipmestrovic/kaladont"

USER kaladont
EXPOSE 3000

CMD ["node", "dist/index.js"]
