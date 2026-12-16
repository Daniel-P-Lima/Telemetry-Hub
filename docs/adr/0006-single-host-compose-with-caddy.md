# ADR-006: Run the demo as one Docker Compose stack behind Caddy

- **Date:** 2026-12-16
- **Related requirements:** NFR-07

## Context

The demo must run on AWS by 2026-12-23 (#27) and on any developer's machine with one command (#26).

Until now only the infrastructure ran in Compose: the database, the broker and Prometheus. The ingestor, the API, the dashboard and the simulator ran with `npm`, which meant four terminals. Starting from scratch also took several manual steps:

- creating the Mosquitto password file;
- applying the migrations;
- running the seed.

The browser needs one origin for the static dashboard and the API (no CORS), and the live stream is Server-Sent Events, which a proxy must pass through without buffering ([ADR-005](0005-live-readings-over-sse.md)).

## Options considered

**How to run the services**

| Option | Notes |
| --- | --- |
| A: Docker Compose on one machine | One file for the laptop and the server. Enough for a demo of 20 rooms |
| B: Kubernetes or ECS | Scaling and rolling updates the demo does not need, and days of setup |

**Which web server serves the dashboard and proxies the API**

| Option | Notes |
| --- | --- |
| A: nginx | Well known. HTTPS needs certbot and renewal, and SSE needs `proxy_buffering off` |
| B: Caddy | Automatic HTTPS from a domain name. Streams `text/event-stream` without buffering by default. A configuration of about ten lines |
| C: The API serves the static files | One container fewer, but it mixes two jobs, and HTTPS would still need a proxy |

## Decision

**One Compose stack** (`deploy/docker-compose.yml`) runs everything, and **Caddy** in the `web` image serves the dashboard and forwards `/api/*` to the API.

**Images.**

- **Node services:** each has a multi-stage Dockerfile with only its production dependencies, run as the `node` user. In an npm workspaces monorepo, `npm ci --omit=dev -w <service>` still installs every workspace's devDependencies, so a small script ([`deploy/docker/prune-manifests.mjs`](../../deploy/docker/prune-manifests.mjs)) removes them from the manifests before a production install. That took the API image from 809 MB to 425 MB.
- **Web:** contains only Caddy and the built files.

**No manual step besides `.env`.**

- Mosquitto writes its password file from `MQTT_USER` and `MQTT_PASSWORD` on every start.
- A one-shot `migrate` service applies the migrations and the seed. Both are idempotent, so it runs on every `up`.
- `depends_on` with healthchecks orders the start:
  1. database and broker;
  2. `migrate`;
  3. ingestor and API;
  4. simulator and web.

**Only the dashboard is open to the network.** The database, the broker and Prometheus are published on `127.0.0.1`. Development tools on the same machine still reach them, but other machines cannot. This holds even if the server's firewall is misconfigured.

**HTTPS is one variable away.** `SITE_ADDRESS` set to a domain makes Caddy obtain and renew a certificate. With the default `:80` it serves plain HTTP.

**CI runs the stack.** The `compose` job builds every image, starts the stack and passes when all 20 rooms are online and a live reading arrives through Caddy.

## Consequences

**Positive**

- `docker compose up -d --build` starts the demo from a clean machine, locally and on AWS.
- A change that breaks an image or the wiring between containers fails the pull request, not the demo.
- The images hold no compilers or test tools, which makes them smaller and leaves less to patch.

**Negative**

- **One machine, no redundancy.** If the instance stops, the demo stops. That is acceptable for a demo, and the readings survive in the `timescaledb` volume.
- **The Dockerfiles list every workspace's `package.json`.** npm needs them to check the lockfile. A new workspace means one more line in each Dockerfile, or `npm ci` fails.
- **Developing a service on the host means stopping its container first.** Otherwise two copies consume the same readings. Prometheus scrapes only the container.
- **The migrate image is the largest one** (668 MB, down from 1.85 GB with the whole monorepo's dependencies). It carries the Prisma CLI, which brings its engines and the embedded database of `prisma dev`, for a job of a few seconds.
- **The database password must be URL-safe**, because Compose builds `DATABASE_URL` from it.

## References

- [Docker: Multi-stage builds](https://docs.docker.com/build/building/multi-stage/)
- [Docker Compose: Control startup order](https://docs.docker.com/compose/how-tos/startup-order/)
- [Caddy: reverse_proxy, streaming](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy#streaming)
- [Caddy: Automatic HTTPS](https://caddyserver.com/docs/automatic-https)
