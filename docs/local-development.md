# Local development

How to run the whole pipeline on your machine and check that each part works. Each service's README has the details; this page puts them in order.

```
simulator ──MQTT──► Mosquitto ──► ingestor ──► TimescaleDB ──NOTIFY──► API ──SSE──► dashboard
```

All commands run from the repository root. In PowerShell, use `npm.cmd` instead of `npm` whenever a command passes flags after `--`, because PowerShell removes the `--` separator.

There are two ways to run it:

| | When | What runs where |
| --- | --- | --- |
| **A. Everything in Docker** | To see the demo, or check that the images work | Every service in Compose, the dashboard at `http://localhost` |
| **B. One service on the host** | To change a service with hot reload and a debugger | Compose for the rest, that service with `npm run start:dev` |

## A. Everything in Docker

1. Create `deploy/.env` from `deploy/.env.example` and fill in the passwords.
2. Start everything:

   ```bash
   docker compose -f deploy/docker-compose.yml up -d --build
   ```

3. Open `http://localhost`.

That is the whole setup. [deploy/README.md](../deploy/README.md) explains each service, the ports and how to stop it all.

## B. One service on the host

### First-time setup

1. Install the dependencies:

   ```bash
   npm install
   ```

2. Create `deploy/.env` from `deploy/.env.example`. Prisma and the services on the host use `DATABASE_URL` and `MQTT_URL`, which point to `localhost`.

3. Build the shared packages that the services import:

   ```bash
   npm run build -w @telemetry-hub/shared
   npm run build -w @telemetry-hub/db
   ```

   Build them again after you change `packages/shared` or `packages/db`.

### Run

Start the stack, then stop the container of the service you work on. **Never run the same service in a container and on the host at once.** Two ingestors would both store and announce every reading.

| To work on | Stop | Then run on the host |
| --- | --- | --- |
| The dashboard | `web` | `npm run dev -w @telemetry-hub/web`, then open `http://localhost:5173` |
| The API | `api web` | `npm run start:dev -w @telemetry-hub/api` and `npm run dev -w @telemetry-hub/web` |
| The ingestor | `ingestor` | `npm run start:dev -w @telemetry-hub/ingestor` |
| The simulator | `simulator` | `npm.cmd run simulate -w @telemetry-hub/simulator -- --devices 5 --interval 5s` |

For example, to work on the API:

```bash
docker compose -f deploy/docker-compose.yml up -d
docker compose -f deploy/docker-compose.yml stop api web
npm run start:dev -w @telemetry-hub/api
```

The `web` container is stopped too, because Caddy only reaches the API container. Run the dashboard with Vite (`npm run dev -w @telemetry-hub/web`), which forwards `/api` to `localhost:3000`.

When you are done, start the containers again with `docker compose -f deploy/docker-compose.yml up -d`.

**Without the simulator, every room shows No signal.** A room is online only if a reading arrived in the last 60 seconds. The devices are in the database, but nothing is sending their readings.

## Things to try

| Do this | Expect |
| --- | --- |
| `docker compose -f deploy/docker-compose.yml stop simulator`, then wait about a minute | The rooms turn to **No signal** one by one (the 60 s rule) |
| `docker compose -f deploy/docker-compose.yml stop api` | Within 40 s the status changes from **Live** to **Reconnecting** |
| `docker compose -f deploy/docker-compose.yml start api` | **Live** again, with the rooms and the chart reloaded |
| Select a red room | The detail says what to do, and the chart shows the red band above 8 °C |

## When nothing shows up: find where the reading stops

Check each step of the pipeline in order. The first step that shows nothing is where the problem is.

1. **Are the containers up?**

   ```bash
   docker compose -f deploy/docker-compose.yml ps -a
   ```

   A service that keeps restarting, or `migrate` with an exit code other than 0, has the cause in its log: `docker compose -f deploy/docker-compose.yml logs <service>`.

2. **Does the reading reach the broker?**

   ```bash
   docker compose -f deploy/docker-compose.yml exec mosquitto mosquitto_sub -u <MQTT_USER> -P <MQTT_PASSWORD> -t 'telemetry/+/readings' -v
   ```

   If nothing appears, read the simulator's log.

3. **Does the ingestor store it?**
   - Read the ingestor's log.
   - Its metrics count stored and rejected readings. Look them up in Prometheus (`http://localhost:9090`), or at `http://localhost:3001/metrics` when the ingestor runs on the host.

   A reading from a device that is not in the database is rejected. The `migrate` service registers `sim-001` to `sim-020`.

4. **Does the API see it?**
   - Open `http://localhost/api/devices`, or `http://localhost:3000/devices` when the API runs on the host. Each device's `lastReading.receivedAt` should be a few seconds old.
   - For the live stream:

     ```bash
     curl -N http://localhost/api/readings/stream
     ```

     `curl.exe` on Windows. The stream never ends; that is expected.

5. **Does the browser get it?**
   - In DevTools, open **Network** and select the `stream` request.
   - Its **EventStream** tab lists each `reading` and `ping` event as it arrives.

If a client on the host connects but never receives anything, another program may be listening on the same port. See [Troubleshooting](../deploy/README.md#troubleshooting).

## Automated tests

Some tests are **integration tests**: they need TimescaleDB running with the migrations applied. The `migrate` service applies them when Compose starts. The others run anywhere.

| Workspace | Command | Needs the database |
| --- | --- | --- |
| DB | `npm test -w @telemetry-hub/db` | Yes |
| Shared | `npm test -w @telemetry-hub/shared` | No |
| Ingestor | `npm test -w @telemetry-hub/ingestor` | Yes, for `reading-writer.integration.spec.ts` |
| API | `npm test -w @telemetry-hub/api` | Yes, for the integration and live-stream tests |
| Simulator | `npm test -w @telemetry-hub/simulator` | No |
| Dashboard | `npm test -w @telemetry-hub/web` | No |

Run what CI runs, for every workspace:

```bash
npm run lint
npm run typecheck
npm run test:cov
npm run build
```

The integration tests create their own data and clean it up, so they can run while the stack is running. They do not need the API, the ingestor or the simulator.

CI also builds every image and runs the whole stack. It passes when all 20 rooms are online and a live reading arrives through Caddy. Locally, the equivalent is option A followed by a look at the dashboard.
