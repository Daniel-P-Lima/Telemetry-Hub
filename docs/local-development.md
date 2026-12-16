# Local development

How to run the whole pipeline on your machine and check that each part works. Each service's README has the details; this page puts them in order.

```
simulator ──MQTT──► Mosquitto ──► ingestor ──► TimescaleDB ──NOTIFY──► API ──SSE──► dashboard
```

All commands run from the repository root. In PowerShell, use `npm.cmd` instead of `npm` whenever a command passes flags after `--`, because PowerShell removes the `--` separator.

## 1. First-time setup

1. Install the dependencies:

   ```bash
   npm install
   ```

2. Create `deploy/.env` and the Mosquitto password file, as described in [deploy/README.md](../deploy/README.md#first-time-setup).

3. Start Docker, then create the tables and register the demo devices `sim-001` to `sim-020`:

   ```bash
   docker compose -f deploy/docker-compose.yml up -d
   npm run db:migrate -w @telemetry-hub/db
   npm run db:seed -w @telemetry-hub/db
   ```

4. Build the shared packages that the services import:

   ```bash
   npm run build -w @telemetry-hub/shared
   npm run build -w @telemetry-hub/db
   ```

   Build them again after you change `packages/shared` or `packages/db`.

## 2. Run everything

Start Docker if it is not already running (`docker compose -f deploy/docker-compose.yml up -d`), then open one terminal per process:

| Terminal | Command | Ready when |
| --- | --- | --- |
| Ingestor | `npm run start:dev -w @telemetry-hub/ingestor` | It logs that it is connected to MQTT |
| API | `npm run start:dev -w @telemetry-hub/api` | It listens on port 3000 |
| Dashboard | `npm run dev -w @telemetry-hub/web` | Vite serves `http://localhost:5173` |
| Simulator | `npm.cmd run simulate -w @telemetry-hub/simulator -- --devices 14 --interval 5s --door-open sim-003 --door-open sim-011` | It logs the readings it publishes |

Open `http://localhost:5173`. Within a few seconds:

- The status shows **Live**.
- `sim-001` to `sim-014` turn blue.
- `sim-003` and `sim-011`, with their doors open, turn red when they pass 8 °C.
- `sim-015` to `sim-020` stay striped (**No signal**), because nothing publishes for them.

**Without the simulator, every room shows No signal.** A room is online only if a reading arrived in the last 60 seconds. The devices are in the database, but nothing is sending their readings.

## 3. Things to try

| Do this | Expect |
| --- | --- |
| Stop the simulator (Ctrl+C) and wait about a minute | The rooms turn to **No signal** one by one (the 60 s rule) |
| Stop the API | Within 40 s the status changes from **Live** to **Reconnecting** |
| Start the API again | **Live** again, with the rooms and the chart reloaded |
| Select a red room | The detail says what to do, and the chart shows the red band above 8 °C |

## 4. When nothing shows up: find where the reading stops

Check each step of the pipeline in order. The first step that shows nothing is where the problem is.

1. **Does the reading reach the broker?**

   ```bash
   docker exec mosquitto mosquitto_sub -h localhost -u <MQTT_USER> -P <MQTT_PASSWORD> -t 'telemetry/+/readings' -v
   ```

   If nothing appears, check the simulator's log and the MQTT credentials in `deploy/.env`.

2. **Does the ingestor store it?**
   - Read the ingestor's log.
   - Its metrics at `http://localhost:3001/metrics` count accepted and rejected readings.

   A reading from a device that is not in the database is rejected: run the seed, or use a `--prefix` the seed registered.

3. **Does the API see it?**
   - Open `http://localhost:3000/devices`. Each device's `lastReading.receivedAt` should be a few seconds old.
   - For the live stream:

     ```bash
     curl -N http://localhost:3000/readings/stream
     ```

     `curl.exe` on Windows. The stream never ends; that is expected.

4. **Does the browser get it?**
   - In DevTools, open **Network** and select the `stream` request.
   - Its **EventStream** tab lists each `reading` and `ping` event as it arrives.

If a client connects but never receives anything, another program may be listening on the same port. See [Troubleshooting](../deploy/README.md#troubleshooting).

## 5. Automated tests

Some tests are **integration tests** that need TimescaleDB running with the migrations applied (step 1). The others run anywhere.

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
