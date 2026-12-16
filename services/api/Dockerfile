# REST + SSE API. Build context: the repository root.
#   docker build -f services/api/Dockerfile -t telemetry-hub/api .
#
# Three stages:
#   build  installs everything and compiles shared, db and the API
#   deps   installs only the production dependencies of those three
#   final  the compiled code plus those dependencies, run as a non-root user
#
# The ingestor and the simulator follow the same layout.

# ---- build -----------------------------------------------------------------
FROM node:22-alpine AS build
WORKDIR /repo

# Manifests first: `npm ci` is the slow step, and Docker reuses this layer
# until a package.json or the lockfile changes, not on every code change.
# npm needs every workspace's manifest to check the lockfile.
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
COPY services/api/package.json services/api/
COPY services/ingestor/package.json services/ingestor/
COPY services/simulator/package.json services/simulator/
COPY web/package.json web/
RUN npm ci

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY packages/db packages/db
COPY services/api services/api
# Order matters: the API imports db, and db's build runs `prisma generate`.
# prisma.config.ts requires DATABASE_URL even though generate never connects:
# a placeholder, set for this command only, satisfies it.
RUN npm run build -w @telemetry-hub/shared \
 && DATABASE_URL=postgresql://build@localhost/unused npm run build -w @telemetry-hub/db \
 && npm run build -w @telemetry-hub/api

# ---- deps ------------------------------------------------------------------
FROM node:22-alpine AS deps
WORKDIR /repo
COPY package.json package-lock.json deploy/docker/prune-manifests.mjs ./
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
COPY services/api/package.json services/api/
# See prune-manifests.mjs for why `npm ci --omit=dev` is not enough here.
RUN node prune-manifests.mjs packages/shared packages/db services/api \
 && npm install --omit=dev --omit=peer --no-audit --no-fund

# ---- final -----------------------------------------------------------------
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /repo

# The package.json files are needed at runtime: they declare "type": "module"
# and the entry points that `import '@telemetry-hub/db'` resolves to.
COPY --from=deps /repo/node_modules node_modules
COPY package.json ./
COPY packages/shared/package.json packages/shared/
COPY --from=build /repo/packages/shared/dist packages/shared/dist
COPY packages/db/package.json packages/db/
COPY --from=build /repo/packages/db/dist packages/db/dist
COPY services/api/package.json services/api/
COPY --from=build /repo/services/api/dist services/api/dist

USER node
EXPOSE 3000
CMD ["node", "services/api/dist/main.js"]
