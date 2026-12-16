import { Injectable } from '@nestjs/common';
import {
  collectDefaultMetrics,
  Counter,
  Histogram,
  Registry,
} from 'prom-client';
import type { RejectionReason } from '../readings/validate-reading.js';

/**
 * Prometheus metrics for the ingestor.
 *
 * Each instance owns its own {@link Registry} instead of using prom-client's
 * global one. Nest creates a single instance, so the app is unaffected, and
 * tests can create as many instances as they like without hitting
 * "A metric with the name ... has already been registered".
 *
 * The registry stays private: callers record events through methods such as
 * {@link incrementRejected} and read the exposition text through
 * {@link metrics} and {@link contentType}, without depending on prom-client.
 */
@Injectable()
export class IngestMetrics {
  /** Holds every ingestor metric, including the default process metrics. */
  private readonly registry = new Registry();

  private readonly rejectedTotal = new Counter({
    name: 'ingest_rejected_total',
    help: 'Readings rejected and sent to telemetry/rejected.',
    labelNames: ['reason'] as const,
    registers: [this.registry],
  });

  private readonly storedTotal = new Counter({
    name: 'ingest_stored_total',
    help: 'Readings written to the database.',
    registers: [this.registry],
  });

  private readonly duplicatesTotal = new Counter({
    name: 'ingest_duplicates_total',
    help: 'Readings skipped because the same device_id, ts and seq was already stored (FR-04).',
    registers: [this.registry],
  });

  private readonly batchDuration = new Histogram({
    name: 'ingest_batch_duration_seconds',
    help: 'Time to store one batch of readings, including the NOTIFY.',
    // From 5 ms to 2.5 s: a healthy batch takes tens of milliseconds.
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5],
    registers: [this.registry],
  });

  constructor() {
    // CPU, memory, event-loop lag, GC and handles (NFR-04). Without
    // `register`, they would go to the global registry, which /metrics does
    // not serve. Field initializers run first, so the registry already exists.
    collectDefaultMetrics({ register: this.registry });
  }

  /** Increments `ingest_rejected_total` for the given reason. */
  incrementRejected(reason: RejectionReason): void {
    this.rejectedTotal.inc({ reason });
  }

  /** Records the outcome of one batch: rows inserted and duplicates skipped. */
  recordStored(stored: number, duplicates: number): void {
    this.storedTotal.inc(stored);
    this.duplicatesTotal.inc(duplicates);
  }

  /** Starts timing a batch; call the returned function when it is done. */
  startBatchTimer(): () => void {
    const end = this.batchDuration.startTimer();
    return () => {
      end();
    };
  }

  /** Every metric in the Prometheus text format, as served by `GET /metrics`. */
  async metrics(): Promise<string> {
    return this.registry.metrics();
  }

  /** Content type of {@link metrics}, for the HTTP response header. */
  get contentType(): string {
    return this.registry.contentType;
  }
}
