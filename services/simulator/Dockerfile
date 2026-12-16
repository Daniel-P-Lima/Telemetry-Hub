# Fleet simulator CLI. Build context: the repository root.
#   docker build -f services/simulator/Dockerfile -t telemetry-hub/simulator .
#   docker run --rm -e MQTT_URL=... telemetry-hub/simulator --devices 5
#
# Same three stages as services/api/Dockerfile, which explains each step.
# The simulator does not use the database, so packages/db is left out.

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
COPY services/simulator services/simulator
RUN npm run build -w @telemetry-hub/shared \
 && npm run build -w @telemetry-hub/simulator

# ---- deps ------------------------------------------------------------------
FROM node:22-alpine AS deps
WORKDIR /repo
COPY package.json package-lock.json deploy/docker/prune-manifests.mjs ./
COPY packages/shared/package.json packages/shared/
COPY services/simulator/package.json services/simulator/
RUN node prune-manifests.mjs packages/shared services/simulator \
 && npm install --omit=dev --omit=peer --no-audit --no-fund

# ---- final -----------------------------------------------------------------
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /repo

COPY --from=deps /repo/node_modules node_modules
COPY package.json ./
COPY packages/shared/package.json packages/shared/
COPY --from=build /repo/packages/shared/dist packages/shared/dist
COPY services/simulator/package.json services/simulator/
COPY --from=build /repo/services/simulator/dist services/simulator/dist

USER node
# ENTRYPOINT is the program, CMD its default options: arguments given to
# `docker run` or to `command:` in Compose replace only the options.
ENTRYPOINT ["node", "services/simulator/dist/src/main.js"]
CMD ["--devices", "5", "--interval", "10s"]
