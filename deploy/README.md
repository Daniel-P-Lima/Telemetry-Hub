# Deploy

Docker Compose runs the whole pipeline: Mosquitto, TimescaleDB, the migrations and seed, the ingestor, the API, the dashboard behind Caddy, the simulator and Prometheus. The same file runs the demo on a laptop and on a server (NFR-07).

```
simulator ─MQTT─► mosquitto ─► ingestor ─► timescaledb ─NOTIFY─► api ─► web (Caddy) ─► browser
```

All commands below run from the repository root. To run the demo on a server, see [aws/README.md](aws/README.md): there the images come from ghcr.io instead of being built.

## Start

1. Create the environment file and fill in the empty values (passwords, user names):

   ```bash
   cp deploy/.env.example deploy/.env
   ```

2. Build the images and start everything:

   ```bash
   docker compose -f deploy/docker-compose.yml up -d --build
   ```

   The first build takes a few minutes. Later starts take seconds.

3. Open `http://localhost`, or `http://localhost:<WEB_PORT>` if you changed `WEB_PORT`. Within about 30 seconds the 20 cold rooms show live readings. Two of them (`sim-003` and `sim-011`) have their door open and go above 8 °C.

There is nothing else to set up. Mosquitto creates its user from `MQTT_USER` and `MQTT_PASSWORD` on every start, and the `migrate` service creates the tables and registers the demo devices.

Check the state of each service:

```bash
docker compose -f deploy/docker-compose.yml ps -a
```

| Service | Expected |
| --- | --- |
| `timescaledb`, `mosquitto`, `ingestor`, `api` | `Up (healthy)` |
| `web`, `simulator` | `Up` |
| `prometheus` | `Up (healthy)` |
| `migrate` | `Exited (0)`: it runs once and stops |

Follow the logs of one service:

```bash
docker compose -f deploy/docker-compose.yml logs -f ingestor
```

## What runs where

| Service | Image | Reachable at |
| --- | --- | --- |
| `web` | `web/Dockerfile`: Caddy with the built dashboard | `http://localhost:<WEB_PORT>` (80), **from any machine** |
| `api` | `services/api/Dockerfile` | Through Caddy only: `http://localhost/api/...` |
| `ingestor` | `services/ingestor/Dockerfile` | Inside Compose only (`ingestor:3001/metrics`) |
| `simulator` | `services/simulator/Dockerfile` | Publishes to the broker |
| `migrate` | `packages/db/Dockerfile` | Runs once at start |
| `timescaledb` | `timescale/timescaledb-ha` | `127.0.0.1:<POSTGRES_PORT>` (5432) |
| `mosquitto` | `eclipse-mosquitto` | `127.0.0.1:<MQTT_MOSQUITTO_PORT>` (1883) |
| `prometheus` | `prom/prometheus` | `127.0.0.1:<PROMETHEUS_PORT>` (9090) |

**Only the dashboard is open to the network.** The database, the broker and Prometheus are published on `127.0.0.1`. Tools on the same machine reach them (Prisma, `npm run start:dev`, the simulator CLI), but other machines cannot, even on a server with no firewall. Inside Compose the services reach each other by service name, such as `timescaledb:5432` and `mosquitto:1883`.

## How the images are built

Every image builds from the repository root, because the services import `packages/shared` and `packages/db`.

- **Node services:** the API, the ingestor and the simulator use multi-stage builds.
  - **`build`:** installs every dependency and compiles TypeScript.
  - **`deps`:** installs only the production dependencies of the service and the packages it uses.
  - **final:** gets the compiled code and those dependencies, and runs as the `node` user.

  `services/api/Dockerfile` explains each step. [`docker/prune-manifests.mjs`](docker/prune-manifests.mjs) explains why `npm ci --omit=dev` is not enough in a workspaces monorepo.
- **Web:** compiles the Vue app, then copies only the static files into a Caddy image, with no Node.js inside. [`web/Caddyfile`](../web/Caddyfile) serves them and forwards `/api/*` to the API without the prefix. Caddy passes the SSE stream through without buffering.
- **Migrate:** the same three stages, except that the `deps` stage keeps two dev dependencies of `packages/db`. These are the Prisma CLI, which `prisma migrate deploy` runs, and `dotenv`, which `prisma.config.ts` imports. The script's `--keep-dev` option does this. It runs for a few seconds and exits.

After changing code, rebuild and restart what changed:

```bash
docker compose -f deploy/docker-compose.yml up -d --build
```

## Stop

Stop the containers and keep them, to start them again later with `start`:

```bash
docker compose -f deploy/docker-compose.yml stop
docker compose -f deploy/docker-compose.yml start
```

Stop only the simulator, to watch the rooms turn to "No signal" after 60 seconds:

```bash
docker compose -f deploy/docker-compose.yml stop simulator
```

Remove the containers. The data is kept:

```bash
docker compose -f deploy/docker-compose.yml down
```

Remove the containers **and delete all data**: readings, broker state, Prometheus history and Caddy certificates.

```bash
docker compose -f deploy/docker-compose.yml down -v
```

## Developing a service on the host

To run one service with `npm run start:dev` (hot reload, debugger), start the stack without its container. The other containers keep running, and the host process reaches the database and the broker on `localhost`.

For example, to work on the API:

```bash
docker compose -f deploy/docker-compose.yml up -d
docker compose -f deploy/docker-compose.yml stop api web
npm run start:dev -w @telemetry-hub/api
npm run dev -w @telemetry-hub/web
```

The dashboard is then at `http://localhost:5173`, and Vite forwards `/api` to the API on port 3000.

**Do not run two copies of the same service.** Two ingestors both subscribe and both store every reading. The primary key drops the duplicate, but each reading is announced twice. Stop the container before you start the service on the host.

Prometheus scrapes the ingestor container (`ingestor:3001`). An ingestor running on the host is not scraped, and the `IngestorDown` alert fires while the container is stopped.

[docs/local-development.md](../docs/local-development.md) has the full development guide and the tests.

## After changing the configuration

Compose reads `deploy/.env` when it creates the containers. After you change `.env` or `docker-compose.yml`, run `up -d` again to recreate the affected services.

Changes to `deploy/mosquitto/config/mosquitto.conf` need a restart:

```bash
docker compose -f deploy/docker-compose.yml restart mosquitto
```

The same goes for `deploy/prometheus/`. Check the files before restarting:

```bash
docker run --rm --entrypoint promtool -v "$(pwd)/deploy/prometheus:/etc/prometheus:ro" \
  prom/prometheus:v3.17.0 check config /etc/prometheus/prometheus.yml
docker compose -f deploy/docker-compose.yml restart prometheus
```

## Prometheus

Prometheus scrapes the ingestor's `GET /metrics` every 15 seconds and evaluates the alerting rules in `deploy/prometheus/alerts.yml`. Its UI is at `http://localhost:<PROMETHEUS_PORT>` (9090).

- **Status → Target health:** the `ingestor` job must be `UP`. When it is `DOWN`, the error column says why, usually that the ingestor container is not running.
- **Query:** try `sum by (reason) (rate(ingest_rejected_total[5m]))` for rejections per second.
- **Alerts:**
  - `ReadingsBeingRejected` fires when there are more than 0.1 rejections/s for 2 minutes.
  - `IngestorDown` fires when scraping fails for 1 minute.

  There is no Alertmanager yet, so a firing alert shows here but notifies nobody.

`rate()` needs at least two scrapes that see the counter increase. A counter that appears for the first time with a value of 5 shows a rate of 0 until it changes again.

## Troubleshooting

### `migrate` exited with an error, and nothing else started

The ingestor and the API wait for the migrations. Read the cause:

```bash
docker compose -f deploy/docker-compose.yml logs migrate
```

`P1000: Authentication failed` means the database was created earlier with another password. The password only takes effect on an empty database. Either use the old password, or delete the data with `down -v`.

### The dashboard does not open

- Another program may use port 80. Set `WEB_PORT=8080` in `deploy/.env`, run `up -d` and open `http://localhost:8080`.
- `docker compose ps` shows `web` waiting: Caddy starts after the API is healthy. Read `logs api`.

### A client connects but talks to the wrong server

**Symptoms:**

- The ingestor on the host connects to MQTT but never receives readings.
- Prisma fails with `P1000: Authentication failed` although the password in `deploy/.env` is right.

**Cause:** a service installed directly on the machine, such as Mosquitto or PostgreSQL running as a Windows service, listens on the same port as the container. Connections to `localhost` reach that local service instead of the container. Docker can still publish the port, so nothing fails at startup. This only affects tools on the host: the containers talk to each other directly.

**Diagnose:** check which processes listen on the port.

```powershell
# Windows
Get-NetTCPConnection -LocalPort 1883 -State Listen   # or 5432
Get-Service *mosquitto*, *postgres*
```

```bash
# Linux and macOS
sudo lsof -i :1883   # or :5432
```

**Fix:** choose one of these.

- Stop the local service and set it to start manually, for example `Stop-Service mosquitto` and `Set-Service mosquitto -StartupType Manual` in an administrator PowerShell.
- Keep the local service and publish the container on another port. Change `MQTT_MOSQUITTO_PORT` or `POSTGRES_PORT` in `deploy/.env`, update `MQTT_URL` or `DATABASE_URL` to match, and run `up -d` again.
