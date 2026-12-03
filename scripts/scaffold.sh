#!/usr/bin/env bash
# Scaffolds the Telemetry Hub monorepo (issue: "Set up monorepo structure").
# Safe to run more than once: it never overwrites existing files.
#
# Usage (from the repository root):
#   bash scripts/scaffold.sh

set -euo pipefail

# write <path> <content> — creates the file only if it does not exist yet
write() {
  local path="$1" content="$2"
  mkdir -p "$(dirname "$path")"
  if [ -e "$path" ]; then
    echo "skip   $path (already exists)"
  else
    printf '%s\n' "$content" > "$path"
    echo "create $path"
  fi
}

# folder <path> <title> <description> — folder with a short README
folder() {
  write "$1/README.md" "# $2

$3"
}

folder firmware "Firmware" \
"ESP32 firmware in Rust (esp-hal + Embassy), simulated in Wokwi. See ADR-001."

folder services/ingestor "Ingestor" \
"NestJS service that consumes MQTT telemetry, validates it and writes it to TimescaleDB."

folder services/api "API" \
"NestJS REST + WebSocket API for history queries and real-time updates."

folder services/simulator "Fleet simulator" \
"Node.js CLI that publishes readings from virtual cold rooms for testing and load tests."

folder packages/shared "Shared" \
"Telemetry payload types and DTOs shared by the ingestor, the API and the simulator."

folder web "Dashboard" \
"Vue 3 + TypeScript dashboard with live charts, devices and alert rules."

folder deploy "Deploy" \
"Docker Compose and configuration for Mosquitto, TimescaleDB, Prometheus and Grafana."

folder docs/adr "Architecture Decision Records" \
"One file per significant decision: context, options, decision, consequences."

folder docs/retros "Sprint retrospectives" \
"One file per sprint (sprint-NN.md): what worked, what did not, one action."

write .editorconfig "root = true

[*]
charset = utf-8
end_of_line = lf
indent_style = space
indent_size = 2
insert_final_newline = true
trim_trailing_whitespace = true

[*.rs]
indent_size = 4

[*.md]
trim_trailing_whitespace = false"

write .gitignore "# Node
node_modules/
dist/
coverage/
*.tsbuildinfo

# Rust
firmware/target/

# Environment and secrets
.env
.env.*
!.env.example

# Logs and OS files
*.log
.DS_Store

# Editors
.idea/
.vscode/*
!.vscode/extensions.json"

write package.json '{
  "name": "telemetry-hub",
  "private": true,
  "description": "End-to-end IoT telemetry platform: Rust firmware, NestJS backend, Vue dashboard.",
  "license": "MIT",
  "workspaces": [
    "packages/*",
    "services/*",
    "web"
  ],
  "engines": {
    "node": ">=22"
  },
  "scripts": {
    "lint": "npm run lint --workspaces --if-present",
    "format:check": "npm run format:check --workspaces --if-present",
    "typecheck": "npm run typecheck --workspaces --if-present",
    "db:migrate": "npm run db:migrate --workspaces --if-present",
    "test:cov": "npm run test:cov --workspaces --if-present",
    "build": "npm run build --workspaces --if-present"
  }
}'

echo
echo "Done. Next: npm install (creates package-lock.json), then commit."
