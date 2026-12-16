# Web

Vue 3 + TypeScript dashboard for the cold rooms, built with Vite and ECharts (FR-06, FR-08).

- The headline answers the operator's question in one sentence: it names the rooms above 8 °C, says when rooms have no signal, or says every room is cold enough.
- Below it, a count of rooms per status, each with its icon: too warm, no signal, cold enough. The map uses the same icons and colours, so this line is also the map's legend.
- The map: one square per cold room, with its status icon, its name and its temperature. Colder rooms are a deeper blue, rooms close to the limit are almost white, rooms above 8 °C are red, and rooms with no signal are striped.
- Selecting a room shows its detail: what its status means and what to do, its temperature, a chart of the last hour (history, then live readings, with the range above 8 °C tinted red), humidity, power and the time of the last reading. The page opens on the first warm room. On narrow screens, selecting a room scrolls to its detail.
- A label shows the live stream's state: `Live`, `Connecting` or `Reconnecting`.

## Design

The page is for a supermarket operator whose main job is to spot a warm room quickly and know what to do. It should make sense without anyone explaining it:

- **One status, one icon, one colour,** defined once in `src/status.ts` and used everywhere.

  | Status | Icon (Lucide) | Look | Meaning |
  | --- | --- | --- | --- |
  | Too warm | `TriangleAlert` | Red tile | Reporting, above 8 °C |
  | No signal | `WifiOff` | Striped tile | Silent for more than 60 s. Its last reading may be stale, so it is never shown as warm or fine |
  | Cold enough | `Snowflake` | Blue tile, paler near the limit | Reporting, at or below 8 °C |
  | Waiting | `Hourglass` | Outlined tile | Registered, never reported |

- **Plain words.** Each status has a sentence that says what it means and, when needed, what to do ("Check the door and the cooling"). A hint above the map says how to use it.
- **Palette:** frost `#e9eff2` background, ink `#16242e` text, glacier `#2f7fa3` for cold, alarm `#c8322b` only for above the limit.
- **Type:** one family, Archivo (self-hosted with `@fontsource-variable/archivo`). Temperatures use its condensed width and a heavy weight, like a cold-room controller's display.
- **Icons:** [Lucide](https://lucide.dev) through `lucide-vue-next`. Each icon is imported by name, so the bundle carries only the ones used.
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
| Docker Compose | Caddy, in the `web` image: `web/Dockerfile` builds the app and `web/Caddyfile` serves it and forwards `/api` |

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
| `src/fleet.ts` | Pure rules: apply a reading, online, room status, headline, tile colour, "12 s ago" |
| `src/status.ts` | Icon, name and meaning of each room status |
| `src/chart-series.ts` | Pure chart data: history to points, append a reading, break gaps |
| `src/components/RoomTile.vue` | One room's square on the map |
| `src/components/RoomDetail.vue` | The selected room's detail, with the chart in its slot |
| `src/components/TemperatureChart.vue` | The selected room's chart. Loaded on demand, so ECharts (about 180 kB gzipped) is a separate file and the map shows up first |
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
- `RoomTile.spec.ts` mounts a square: each status, its label for screen readers, click.
- `RoomDetail.spec.ts` checks the plain-language status, the readings and the chart slot.
- `TemperatureChart.spec.ts` replaces the API and ECharts with stand-ins. It checks the history, live readings, readings that arrive during the history load, reloads, and cleanup.
- `useFleet.spec.ts` replaces `EventSource` with a fake the test drives. It checks the first load, readings, reconnects, the watchdog and the 60 s offline rule.
