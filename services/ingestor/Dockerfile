# MQTT consumer that stores readings. Build context: the repository root.
#   docker build -f services/ingestor/Dockerfile -t telemetry-hub/ingestor .
#
# Same three stages as services/api/Dockerfile, which explains each step.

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
COPY packages/shared packages/shared
COPY packages/db packages/db
COPY services/ingestor services/ingestor
RUN npm run build -w @telemetry-hub/shared \
 && DATABASE_URL=postgresql://build@localhost/unused npm run build -w @telemetry-hub/db \
 && npm run build -w @telemetry-hub/ingestor

# ---- deps ------------------------------------------------------------------
FROM node:22-alpine AS deps
WORKDIR /repo
COPY package.json package-lock.json deploy/docker/prune-manifests.mjs ./
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
COPY services/ingestor/package.json services/ingestor/
RUN node prune-manifests.mjs packages/shared packages/db services/ingestor \
 && npm install --omit=dev --omit=peer --no-audit --no-fund

# ---- final -----------------------------------------------------------------
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /repo

COPY --from=deps /repo/node_modules node_modules
COPY package.json ./
COPY packages/shared/package.json packages/shared/
COPY --from=build /repo/packages/shared/dist packages/shared/dist
COPY packages/db/package.json packages/db/
COPY --from=build /repo/packages/db/dist packages/db/dist
COPY services/ingestor/package.json services/ingestor/
COPY --from=build /repo/services/ingestor/dist services/ingestor/dist

USER node
# GET /metrics, scraped by Prometheus.
EXPOSE 3001
CMD ["node", "services/ingestor/dist/main.js"]
