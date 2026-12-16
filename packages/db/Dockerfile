# One-shot job: applies the migrations, then registers the demo store and
# devices (both are idempotent, so it runs on every `docker compose up`).
# Build context: the repository root.
#   docker build -f packages/db/Dockerfile -t telemetry-hub/migrate .
#
# Same three stages as services/api/Dockerfile, which explains each step.
# The difference: the image runs the Prisma CLI (`prisma migrate deploy`),
# a dev dependency, so the deps stage keeps it, with dotenv, which
# prisma.config.ts imports.

# ---- build -----------------------------------------------------------------
FROM node:22-alpine AS build
WORKDIR /repo

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
COPY services/api/package.json services/api/
COPY services/ingestor/package.json services/ingestor/
COPY services/simulator/package.json services/simulator/
COPY web/package.json web/
RUN npm ci

COPY tsconfig.base.json ./
COPY packages/db packages/db
# The seed is compiled TypeScript. See services/api/Dockerfile for the
# DATABASE_URL placeholder.
RUN DATABASE_URL=postgresql://build@localhost/unused npm run build -w @telemetry-hub/db

# ---- deps ------------------------------------------------------------------
FROM node:22-alpine AS deps
WORKDIR /repo
COPY package.json package-lock.json deploy/docker/prune-manifests.mjs ./
COPY packages/db/package.json packages/db/
RUN node prune-manifests.mjs --keep-dev=prisma,dotenv packages/db \
 && npm install --omit=dev --omit=peer --no-audit --no-fund

# ---- final -----------------------------------------------------------------
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /repo

COPY --from=deps /repo/node_modules node_modules
# Packages that npm could not hoist to the root, because the root already has
# another version: db's dotenv sits here, next to Prisma's own older dotenv.
COPY --from=deps /repo/packages/db/node_modules packages/db/node_modules
COPY package.json ./
COPY packages/db/package.json packages/db/prisma.config.ts packages/db/
# The migrations, read by `prisma migrate deploy`.
COPY packages/db/prisma packages/db/prisma
# The compiled seed and Prisma client.
COPY --from=build /repo/packages/db/dist packages/db/dist

WORKDIR /repo/packages/db
USER node
# The CLI is called by its path: `npx prisma` would also work, but npx can
# fall back to downloading a package when it does not find one.
CMD ["sh", "-c", "../../node_modules/.bin/prisma migrate deploy && node dist/src/seed-cli.js"]
