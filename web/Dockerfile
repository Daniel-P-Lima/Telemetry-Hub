# The dashboard, served by Caddy with the API behind /api.
# Build context: the repository root.
#   docker build -f web/Dockerfile -t telemetry-hub/web .
#
#   build  compiles the Vue app into static files (web/dist)
#   final  Caddy and those files only: no Node.js, no node_modules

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

COPY web web
# VITE_API_URL is left unset, so the app calls /api on the same origin and
# Caddy forwards it (see web/Caddyfile).
RUN npm run build -w @telemetry-hub/web

# ---- final -----------------------------------------------------------------
FROM caddy:2.10-alpine
COPY web/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/web/dist /srv
