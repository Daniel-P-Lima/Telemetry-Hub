# Build context: repository root
#   docker build -f services/api/Dockerfile -t telemetry-hub/api .

# ---- Build stage -----------------------------------------------------------
FROM node:22-alpine AS build
WORKDIR /repo

# Install with the monorepo's single lockfile
COPY . .
RUN npm ci

# Build only the API workspace, then drop dev dependencies
RUN npm run build -w @telemetry-hub/api \
 && npm prune --omit=dev

# ---- Runtime stage ---------------------------------------------------------
FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /repo

# Root node_modules holds the hoisted production dependencies
COPY --from=build /repo/package.json ./
COPY --from=build /repo/node_modules ./node_modules
COPY --from=build /repo/services/api/package.json ./services/api/
COPY --from=build /repo/services/api/dist ./services/api/dist

USER node
EXPOSE 3000
CMD ["node", "services/api/dist/main.js"]
