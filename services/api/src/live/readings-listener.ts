import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import pg from 'pg';
import { Subject, type Observable } from 'rxjs';
import { READINGS_CHANNEL } from '@telemetry-hub/db';
import { toLiveReading, type LiveReading } from './live-reading.js';

export const RECONNECT_BASE_MS = 1_000;
export const RECONNECT_MAX_MS = 30_000;

/** Wait before reconnect attempt `attempt` (0, 1, 2...): 1 s, 2 s, 4 s... up to 30 s. */
export function reconnectDelay(attempt: number): number {
  return Math.min(RECONNECT_BASE_MS * 2 ** attempt, RECONNECT_MAX_MS);
}

/**
 * Runs `LISTEN readings` on its own PostgreSQL connection and publishes every
 * notification as a LiveReading on `readings$`, shared by all SSE clients.
 *
 * LISTEN belongs to one connection, so it cannot use Prisma's pool, where
 * each query may run on a different connection. When that connection drops
 * (database restart, network), it reconnects with exponential backoff and
 * LISTENs again. Readings sent while it is disconnected are not replayed:
 * the dashboard fills the gap from the history endpoint.
 */
@Injectable()
export class ReadingsListener
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(ReadingsListener.name);
  private readonly subject = new Subject<LiveReading>();
  readonly readings$: Observable<LiveReading> = this.subject.asObservable();

  private readonly connectionString: string;
  private client: pg.Client | null = null;
  private retryTimer: NodeJS.Timeout | null = null;
  private attempt = 0;
  private stopped = false;

  constructor(config: ConfigService) {
    this.connectionString = config.getOrThrow<string>('DATABASE_URL');
  }

  /** True while the LISTEN connection is up. */
  get listening(): boolean {
    return this.client !== null;
  }

  // Not awaited on purpose: if the database is down at startup, the API still
  // starts (history and /health keep working) and the listener keeps retrying.
  onApplicationBootstrap(): void {
    void this.connect();
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    // Completing the subject ends every open SSE response, so the HTTP server
    // can close instead of waiting for the browsers to hang up.
    this.subject.complete();
    const client = this.client;
    this.client = null;
    await client?.end().catch(() => undefined);
  }

  /** PID of the server process behind the LISTEN connection (for tests). */
  async backendPid(): Promise<number | null> {
    if (!this.client) return null;
    const res = await this.client.query<{ pid: number }>(
      'SELECT pg_backend_pid() AS pid',
    );
    return res.rows[0].pid;
  }

  private async connect(): Promise<void> {
    if (this.stopped) return;

    const client = new pg.Client({
      connectionString: this.connectionString,
      // Shows up in pg_stat_activity, so the connection is easy to find.
      application_name: 'telemetry-api-live',
    });
    client.on('notification', (msg) => this.onNotification(msg));
    // Without an 'error' listener, a dropped connection would crash Node.
    client.on('error', (err) => {
      this.logger.warn(`live readings connection error: ${err.message}`);
    });
    client.on('end', () => {
      // Ignore clients that are not the current one (a failed attempt, or
      // the one closed on shutdown).
      if (client !== this.client) return;
      this.client = null;
      this.logger.warn('live readings connection lost, reconnecting');
      this.scheduleReconnect();
    });

    try {
      await client.connect();
      await client.query(`LISTEN ${READINGS_CHANNEL}`);
    } catch (err) {
      this.logger.warn(
        `could not listen for live readings: ${(err as Error).message}`,
      );
      await client.end().catch(() => undefined);
      this.scheduleReconnect();
      return;
    }

    if (this.stopped) {
      await client.end().catch(() => undefined);
      return;
    }
    this.client = client;
    this.attempt = 0;
    this.logger.log(`listening on channel "${READINGS_CHANNEL}"`);
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.retryTimer) return;
    const delay = reconnectDelay(this.attempt++);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.connect();
    }, delay);
  }

  private onNotification(msg: pg.Notification): void {
    if (msg.channel !== READINGS_CHANNEL || !msg.payload) return;
    const reading = toLiveReading(msg.payload);
    if (reading) {
      this.subject.next(reading);
    } else {
      this.logger.warn(
        `ignored a malformed live reading: ${msg.payload.slice(0, 200)}`,
      );
    }
  }
}
