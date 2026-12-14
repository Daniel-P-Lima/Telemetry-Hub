# Deploy

Docker Compose setup and configuration for the local stack: Mosquitto, TimescaleDB, Prometheus and Grafana (to be added later).

All commands below run from the repository root.

## First-time setup

1. Create the environment file and fill in the values:

   ```bash
   cp deploy/.env.example deploy/.env
   ```

   Quote any value that contains `#`, for example `MQTT_PASSWORD="abc#123"`, or Compose reads the rest as a comment.

2. Create the Mosquitto password file. The broker refuses anonymous clients, and the healthcheck logs in with `MQTT_USER` and `MQTT_PASSWORD`, so use the same user and password as in `deploy/.env`:

   ```bash
   docker run --rm -it -v "$(pwd)/deploy/mosquitto/config:/mosquitto/config" eclipse-mosquitto \
     mosquitto_passwd -c /mosquitto/config/passwd <MQTT_USER>
   ```

   The command prompts for the password. `-c` overwrites an existing file: leave it out to add another user.

## Start

```bash
docker compose -f deploy/docker-compose.yml up -d
```

Check that every service reports `healthy`:

```bash
docker compose -f deploy/docker-compose.yml ps
```

Mosquitto and Prometheus are healthy after about 10 seconds. TimescaleDB can take up to a minute.

Follow the logs of one service:

```bash
docker compose -f deploy/docker-compose.yml logs -f mosquitto
```

## Stop

Stop the containers and keep them, to start them again later with `start`:

```bash
docker compose -f deploy/docker-compose.yml stop
docker compose -f deploy/docker-compose.yml start
```

Remove the containers. The data is kept:

```bash
docker compose -f deploy/docker-compose.yml down
```

Remove the containers **and delete the TimescaleDB and Prometheus data**:

```bash
docker compose -f deploy/docker-compose.yml down -v
```

`down -v` does not touch Mosquitto: its data and logs live in `deploy/mosquitto/data` and `deploy/mosquitto/log`. Delete those folders by hand to reset the broker.

## After changing the configuration

Compose reads `deploy/.env` when the containers are created. After you change it or `docker-compose.yml`, run `up -d` again to recreate the affected services.

Changes to `deploy/mosquitto/config/mosquitto.conf` or `passwd` need a restart:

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

Prometheus scrapes the ingestor's `GET /metrics` every 15 seconds and evaluates the alerting rules in `deploy/prometheus/alerts.yml`. Its UI is at `http://localhost:<PROMETHEUS_PORT>` (9090 in `.env.example`).

The ingestor runs on the host (`npm run start:dev -w @telemetry-hub/ingestor`), not in Compose, so Prometheus reaches it at `host.docker.internal:3001`. The port in `deploy/prometheus/prometheus.yml` must match `INGESTOR_PORT`.

- **Status → Target health:** the `ingestor` job must be `UP`. When it is `DOWN`, the error column says why: usually the ingestor is not running or listens on another port.
- **Query:** try `sum by (reason) (rate(ingest_rejected_total[5m]))` for rejections per second.
- **Alerts:** `ReadingsBeingRejected` (more than 0.1 rejections/s for 2 minutes) and `IngestorDown` (scrape failing for 1 minute). There is no Alertmanager yet, so a firing alert shows here but notifies nobody.

`rate()` needs at least two scrapes that see the counter increase. A counter that appears for the first time with a value of 5 shows a rate of 0 until it changes again.

## Troubleshooting

### A client connects but talks to the wrong server

**Symptoms:**

- The ingestor connects to MQTT but never receives readings.
- Prisma fails with `P1000: Authentication failed` although the password in `deploy/.env` is right.

**Cause:** a service installed directly on the machine, such as Mosquitto or PostgreSQL running as a Windows service, listens on the same port as the container. Connections to `localhost` reach that local service instead of the container. Docker can still publish the port, so nothing fails at startup.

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

Two more checks tell you whether a client really reached the container:

- A connected MQTT subscriber shows up in `docker compose logs mosquitto` and stays connected.
- `docker exec <container> netstat -tn` lists the open connections inside the container.

**Fix:** choose one of these.

- Stop the local service and set it to start manually, for example `Stop-Service mosquitto` and `Set-Service mosquitto -StartupType Manual` in an administrator PowerShell.
- Keep the local service and publish the container on another port. Change `MQTT_MOSQUITTO_PORT` or `POSTGRES_PORT` in `deploy/.env`, update `MQTT_URL` or `DATABASE_URL` to match, and run `up -d` again.
