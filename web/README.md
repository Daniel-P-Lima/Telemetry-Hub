# Web

Vue 3 + TypeScript dashboard for the cold rooms, built with Vite and ECharts (FR-06, FR-08).

- The headline answers the operator's question in one sentence: "All 20 cold rooms are at or below 8 °C", or names the rooms above it.
- One tile per cold room: temperature, humidity, power, online/offline, and when it was last heard from. Each tile has a 0–12 °C scale with the 8 °C limit marked. A room above the limit turns red.
- Selecting a tile shows its temperature chart: the last hour from the history endpoint, then every new reading from the live stream. The range above 8 °C is tinted red. A gap of more than 60 s without readings shows as a break in the line. The page opens on the first warm room, or on the first room if none is warm.
- A label shows the live stream's state: `Live`, `Connecting` or `Reconnecting`.

## Design

The page is for a supermarket operator whose main job is to spot a warm room quickly, so one element carries the design: the **temperature scale** on each tile. It shows where the room sits against the 8 °C limit before you read any number. The rest of the page stays quiet.

| Token | Value | Use |
| --- | --- | --- |
| Frost | `#e9eff2` | Page background |
| Ink | `#16242e` | Text, the scale marker |
| Glacier | `#2f7fa3` | Safe range, chart line |
| Alarm | `#c8322b` | Above 8 °C, the only loud colour |
| Signal | `#2e8a57` | Online, live |

- **Type:** one family, Archivo (self-hosted with `@fontsource-variable/archivo`). Readings use its condensed width and a heavy weight, like a cold-room controller's display. Interface text uses the normal width.
- **Layout:** the rooms form one panel with hairline dividers, and the selected room's chart stays pinned beside it on wide screens. On phones the rooms go two per row, with the chart below.
- ECharts draws on a canvas and cannot read CSS variables, so `TemperatureChart.vue` repeats the palette in `COLORS`. Keep both in step.

## Running locally

The dashboard needs the API, and the API needs data. From the repository root, with the database and the broker from `deploy/` running:

```bash
npm install
npm run build -w @telemetry-hub/shared
npm run build -w @telemetry-hub/db
npm run start:dev -w @telemetry-hub/ingestor
npm run start:dev -w @telemetry-hub/api
npm run simulate -w @telemetry-hub/simulator -- --devices 20 --interval 2s --door-open sim-003
npm run dev -w @telemetry-hub/web
```

Then open <http://localhost:5173>. With `--door-open sim-003`, Cold room 3 warms up and turns red.

## How it talks to the API

The browser always calls the API under `/api`, on the same origin as the page:

| Environment | Who forwards `/api/*` to the API |
| --- | --- |
| `npm run dev` | The Vite dev server (`server.proxy` in `vite.config.ts`), to `http://localhost:3000` |
| Production | The reverse proxy (Caddy, #26) |

The API sees `/devices`, not `/api/devices`: the prefix is removed on the way. Because the page and the API share an origin, the API needs no CORS.

| Variable | Default | Used by |
| --- | --- | --- |
| `VITE_API_URL` | `/api` | The browser code. Read at **build** time: changing it needs a new build. An absolute URL works too, but then the API must allow CORS |
| `API_PROXY_TARGET` | `http://localhost:3000` | The Vite dev server only |

Copy `.env.example` to `.env` in this folder to change them.

## Live updates

One `EventSource` per page, opened by `useFleet`, receives `event: reading` from `GET /readings/stream` (see [ADR-005](../docs/adr/0005-live-readings-over-sse.md)):

- Each reading updates its card and, if that room is selected, the chart.
- When the connection drops, `EventSource` reconnects by itself. Readings sent in the meantime are not replayed, so when the stream opens again the dashboard reloads the device list and the chart's history.
- A watchdog covers the drop that `EventSource` cannot see: a half-open connection, where a proxy keeps the browser's side open after the API is gone. The API sends `event: ping` every 15 s; after 40 s without any event, the dashboard closes the stream and opens a new one.
- A device is shown offline 60 s after its last reading, the same rule as the API.

## Code map

| File | What it does |
| --- | --- |
| `src/useFleet.ts` | State of every room: loads `/devices`, opens the stream, applies readings, reconnects |
| `src/fleet.ts` | Pure rules: apply a reading, online, hot, "12 s ago" |
| `src/chart-series.ts` | Pure chart data: history to points, append a reading, break gaps |
| `src/components/DeviceCard.vue` | One room's card |
| `src/components/TemperatureChart.vue` | The selected room's chart. Loaded on demand, so ECharts (about 180 kB gzipped) is a separate file and the cards show up first |
| `src/api.ts`, `src/types.ts` | HTTP calls and the API's response shapes |

## Scripts

| Script | What it does |
| --- | --- |
| `dev` | Starts the dev server on port 5173, with hot reload |
| `build` | Type-checks, then builds static files into `dist/` |
| `preview` | Serves `dist/` locally, to check a production build |
| `typecheck` | Type-checks `.ts` and `.vue` files with `vue-tsc` |
| `lint` | Runs oxlint |
| `test` | Runs the unit and component tests (Vitest + Vue Test Utils, happy-dom) |
| `test:cov` | Runs the tests with coverage |

Run any of them with `npm run <script> -w @telemetry-hub/web`.

## Tests

- `fleet.spec.ts` and `chart-series.spec.ts` test the pure rules.
- `DeviceCard.spec.ts` mounts a card: values, red above 8 °C, offline, click.
- `TemperatureChart.spec.ts` replaces the API and ECharts with stand-ins. It checks the history, live readings, readings that arrive during the history load, reloads, and cleanup.
- `useFleet.spec.ts` replaces `EventSource` with a fake the test drives. It checks the first load, readings, reconnects, the watchdog and the 60 s offline rule.
