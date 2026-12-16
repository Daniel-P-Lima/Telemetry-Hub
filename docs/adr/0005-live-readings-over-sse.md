# ADR-005: Live readings over Server-Sent Events

- **Date:** 2026-12-16
- **Related requirements:** FR-06, NFR-02

## Context

FR-06 asks for a new reading to appear on the dashboard chart within 2 s of being published. The ingestor already sends one PostgreSQL `NOTIFY readings` per stored reading (#22), so the API only has to `LISTEN` and forward each payload to the browsers.

The traffic goes one way: the server pushes readings, and the browser never sends anything on that channel. Filters and history are ordinary HTTP requests (#23). The demo runs behind Caddy on one AWS machine (#26, #27).

## Options considered

| Option | Direction | Notes |
| --- | --- | --- |
| A: polling `GET /devices` every second | Client pulls | Simple, but one request per second per browser and up to 1 s of extra delay |
| B: WebSocket (`@nestjs/websockets`) | Both ways | A second protocol (`ws://`), a gateway, and reconnection written by hand in the browser |
| C: Server-Sent Events | Server to client | Plain HTTP response (`text/event-stream`); the browser's `EventSource` reconnects by itself |

## Decision

Use **option C**: `GET /readings/stream` is an SSE endpoint (Nest's `@Sse()`).

**Why SSE and not WebSocket.**

- The data flows one way only, which is exactly what SSE does.
- It is ordinary HTTP: it goes through Caddy, AWS load balancers and browser dev tools without anything special, and it can use the same authentication as the rest of the API later (FR-10).
- `EventSource` reconnects automatically after a network drop, so the dashboard needs no reconnection code.
- WebSocket would pay for a feature (client to server messages) the dashboard does not need.

**How it works.**

- `ReadingsListener` holds **one** dedicated `pg` connection running `LISTEN readings`. It cannot use Prisma's pool: `LISTEN` belongs to a single connection, and a pool runs each query on whichever connection is free.
- Each notification becomes a `LiveReading` (camelCase, ISO `ts`, the same shape as `lastReading` in `GET /devices`) on an RxJS `Subject`. Every open SSE response subscribes to it, so 1 or 100 browsers still use one database connection.
- Events are `event: reading` with the JSON in `data`, plus `event: ping` every 15 s so proxies do not close an idle stream.
- If the connection drops, the listener reconnects with exponential backoff (1 s, 2 s, 4 s… up to 30 s) and runs `LISTEN` again. The API starts even when the database is down, and keeps retrying.

**Measured.** With the simulator publishing 5 devices every second, the time from publish to an event read by an HTTP client was 0.3 s at p50 and 0.8 s at p99, well inside the 2 s of FR-06. Most of it is the ingestor's batch wait (up to 500 ms).

## Consequences

**Positive**

- One database connection for the live stream, whatever the number of browsers.
- No new library or protocol: `rxjs` and `pg` were already in the project.
- The browser side is a few lines with `EventSource`.

**Negative**

- **No replay.** `NOTIFY` is fire-and-forget: readings sent while the listener or the browser is disconnected are lost from the stream. They are still in the database, so the dashboard reloads the history (`GET /devices/:id/readings`) after a reconnect.
- **Every client gets every reading.** There is no filter per device or store yet. With 20 devices every few seconds this is a few KB/s; a `?storeId=` filter can be added when the fleet grows.
- **One API instance.** Each instance runs its own `LISTEN`, which is fine for scaling out, but the per-browser stream state lives in that instance's memory.
- Over HTTP/1.1, a browser allows about 6 connections per domain, and each open tab with the stream uses one. HTTP/2 through Caddy removes this limit.
- `NOTIFY` payloads are limited to 8000 bytes, which is why the ingestor sends one notification per reading (#22).

## References

- [MDN: Using server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events)
- [NestJS: Server-Sent Events](https://docs.nestjs.com/techniques/server-sent-events)
- [PostgreSQL: LISTEN](https://www.postgresql.org/docs/current/sql-listen.html) and [NOTIFY](https://www.postgresql.org/docs/current/sql-notify.html)
- [ADR-004: Readings storage and deduplication key](0004-readings-dedupe-key.md)
