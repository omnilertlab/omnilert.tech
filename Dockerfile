# Atelier Foundry production image ([P10], [OPS-1]).
#
# Multi-stage on purpose: the build stage needs dev dependencies and the whole
# repository, the runtime stage needs neither. The application itself is
# zero-environment — it boots on the seeded dataset with no variables set — so
# every environment variable below is an override, not a requirement.

FROM node:20-bookworm-slim AS deps
WORKDIR /app
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM node:20-bookworm-slim AS build
WORKDIR /app
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# The database is generated from the committed drizzle migrations at boot, so the
# build must not depend on an existing .data directory.
RUN pnpm build

FROM node:20-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV DATA_DIR=/data
RUN addgroup --system --gid 1001 foundry && adduser --system --uid 1001 --ingroup foundry foundry
COPY --from=build --chown=foundry:foundry /app/.next ./.next
COPY --from=build --chown=foundry:foundry /app/node_modules ./node_modules
COPY --from=build --chown=foundry:foundry /app/package.json ./package.json
COPY --from=build --chown=foundry:foundry /app/next.config.ts ./next.config.ts
COPY --from=build --chown=foundry:foundry /app/public ./public
COPY --from=build --chown=foundry:foundry /app/drizzle ./drizzle
COPY --from=build --chown=foundry:foundry /app/src ./src
RUN mkdir -p /data && chown foundry:foundry /data
USER foundry
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+ (process.env.PORT||3000) +'/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["pnpm", "start"]
