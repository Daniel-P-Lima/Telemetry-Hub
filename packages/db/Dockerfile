# One-shot job: applies the migrations, then registers the demo store and
# devices (both are idempotent, so it runs on every `docker compose up`).
# Build context: the repository root.
#   docker build -f packages/db/Dockerfile -t telemetry-hub/migrate .
#
# Unlike the services, this image keeps the dev dependencies: `prisma migrate
# deploy` is the Prisma CLI, a dev dependency. It runs for a few seconds and
# then exits, so its size matters less than the services'.

FROM node:22-alpine
WORKDIR /repo

# Same first layers as the services' build stage, so Docker builds them once.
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
# The seed is compiled TypeScript; see services/api/Dockerfile for the
# DATABASE_URL placeholder.
RUN DATABASE_URL=postgresql://build@localhost/unused npm run build -w @telemetry-hub/db

WORKDIR /repo/packages/db
USER node
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/src/seed-cli.js"]
