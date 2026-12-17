# DB

Prisma schema, migrations and database client for the TimescaleDB database (see [ADR-002](../../docs/adr/0002-time-series-database.md)). The ingestor writes readings through this package and the API reads them, so there is a single schema and a single migration history.

## Data model

```
Store  1 ──── N  Device  1 ──── N  Reading
```

- **Store:** a supermarket store, identified by a business `code` such as `SP-001`.
- **Device:** a cold room. Each cold room has exactly one sensor, and the device's `id` is the `device_id` the sensor sends. See [ADR-003](../../docs/adr/0003-device-identity.md).
- **Reading:** one sensor reading, stored in a TimescaleDB hypertable partitioned by `ts`. Its primary key `(device_id, ts, seq)` also deduplicates repeated messages (RF-04). See [ADR-004](../../docs/adr/0004-readings-dedupe-key.md).

Models use `camelCase` fields in Prisma and `snake_case` names in the database (`@map` and `@@map`), so raw SQL never needs quoted identifiers.

## In Docker Compose

The `migrate` service ([`Dockerfile`](Dockerfile)) runs once on every `docker compose up`:

1. It applies the migrations (`prisma migrate deploy`).
2. It runs the demo seed.

Both are idempotent, and the ingestor and the API start only after it exits successfully. Run it on its own with:

```bash
docker compose -f deploy/docker-compose.yml run --rm migrate
```

The image keeps only this package's production dependencies, plus the Prisma CLI and `dotenv` (see [deploy/README.md](../../deploy/README.md#how-the-images-are-built)).

## Setup on the host

The Prisma config (`prisma.config.ts`) reads `DATABASE_URL` from `deploy/.env`. Add it there, pointing at the TimescaleDB container from the host:

```bash
DATABASE_URL="postgresql://postgres:<POSTGRES_PASSWORD>@localhost:<POSTGRES_PORT>/<POSTGRES_DB>"
```

URL-encode the password if it has special characters. In CI, `DATABASE_URL` comes from the workflow instead; a variable that is already set is never overridden by the file.

Start the stack, which also applies the migrations, then generate the client:

```bash
docker compose -f deploy/docker-compose.yml up -d
npm run generate -w @telemetry-hub/db
```

The generated client lives in `generated/` and is not committed: run `generate` again after every schema change. `build` and `typecheck` run it for you.

## Usage

```ts
import { createPrismaClient } from '@telemetry-hub/db';

const prisma = createPrismaClient(process.env.DATABASE_URL!);

// Skips a reading already stored (ON CONFLICT DO NOTHING), see ADR-004.
await prisma.reading.createMany({ data: readings, skipDuplicates: true });
```

The package also re-exports the model types (`Store`, `Device`, `Reading`) and the `Prisma` namespace. Build it (`npm run build -w @telemetry-hub/db`) before another workspace imports it.

## Scripts

Run them from the repository root with `-w @telemetry-hub/db`.

| Script | Command | Use it to |
| --- | --- | --- |
| `generate` | `prisma generate` | Regenerate the client after changing the schema |
| `migrate:dev` | `prisma migrate dev` | Create and apply a new migration locally |
| `db:migrate` | `prisma migrate deploy` | Apply existing migrations only; CI runs this one |
| `db:seed` | `node dist/src/seed-cli.js` | Register the demo store `DEMO-01` and devices `sim-001` to `sim-020`, which the simulator uses. Safe to run again |
| `build` | `prisma generate && tsc` | Compile the package to `dist/` |
| `typecheck` | `prisma generate && tsc --noEmit` | Type check the package and its tests |
| `test` / `test:cov` | `vitest run` | Run the integration tests |

## Tests

The tests in `test/` are integration tests: they run against a real TimescaleDB, because what they check (the hypertable, the primary key, the foreign key) lives in the database. Start the stack first; the `migrate` service applies the migrations:

```bash
docker compose -f deploy/docker-compose.yml up -d
npm test -w @telemetry-hub/db
```

Each run creates its own store and device with random ids and deletes them at the end, so it never touches other data. In CI, the workflow starts a TimescaleDB container and applies the migrations with `npm run db:migrate` before the tests.

## Changing the schema

1. Edit `prisma/schema.prisma`, then format and validate it:

   ```bash
   npx prisma format
   npx prisma validate
   ```

2. Preview the SQL without touching the database:

   ```bash
   npx prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script
   ```

3. Create the migration. Prisma does not know TimescaleDB features such as hypertables, so when a migration needs them, create it without applying it, add the SQL by hand, and then apply it:

   ```bash
   npx prisma migrate dev --create-only --name <name>
   # edit prisma/migrations/<timestamp>_<name>/migration.sql
   npx prisma migrate dev
   ```

**Hypertable rule:** every primary key and unique index on a hypertable must include its time column. A unique index on `readings` therefore has to include `ts`.

**Never edit a migration that was already applied.** Prisma stores a checksum of each applied migration and refuses to continue when the file changes. If it happened on your local database only, `npx prisma migrate reset` recreates it from the migrations; it deletes all data, so never run it against a shared or production database.

## Dependency note

The root `package.json` overrides `effect` to `^3.22.1`. Prisma 7.10.1 pins `effect` 3.20.0, which is affected by [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw) and makes the CI audit fail. Remove the override once a stable Prisma release ships a patched version.
