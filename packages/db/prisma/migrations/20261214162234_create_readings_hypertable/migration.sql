-- Hand-edited after `prisma migrate dev --create-only` (see packages/db/README.md).
-- The TimescaleDB image ships the extension; this makes sure it is enabled in
-- every database the migrations run against (dev, Prisma's shadow DB, CI).
CREATE EXTENSION IF NOT EXISTS timescaledb;

-- CreateTable
CREATE TABLE "readings" (
    "device_id" TEXT NOT NULL,
    "ts" TIMESTAMPTZ(3) NOT NULL,
    "seq" INTEGER NOT NULL,
    "temperature_c" DOUBLE PRECISION NOT NULL,
    "humidity_pct" DOUBLE PRECISION NOT NULL,
    "power_w" DOUBLE PRECISION NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Dedupe key for FR-04. A hypertable's unique keys must include `ts` (ADR-0004).
    CONSTRAINT "readings_pkey" PRIMARY KEY ("device_id","ts","seq")
);

-- AddForeignKey
ALTER TABLE "readings" ADD CONSTRAINT "readings_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Turn readings into a hypertable partitioned by `ts` (default chunk: 7 days).
-- create_default_indexes => false skips the extra index on (ts DESC): the
-- primary key already serves per-device time ranges, every extra index slows
-- down ingestion, and Prisma would see an index missing from schema.prisma as
-- drift and drop it in the next migration (ADR-0004).
SELECT create_hypertable('readings', by_range('ts'), create_default_indexes => false);
