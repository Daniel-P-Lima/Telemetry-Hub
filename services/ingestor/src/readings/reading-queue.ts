import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { Batcher } from './batcher.js';
import { type QueuedReading, ReadingWriter } from './reading-writer.js';

/** Largest batch written in one INSERT. */
export const BATCH_MAX_SIZE = 500;
/** Longest a reading waits before its batch is written. */
export const BATCH_MAX_WAIT_MS = 500;

/**
 * Entry point for validated readings: buffers them and hands them to the
 * {@link ReadingWriter} in batches.
 */
@Injectable()
export class ReadingQueue implements OnModuleDestroy {
  private readonly batcher: Batcher<QueuedReading>;

  constructor(writer: ReadingWriter, logger: PinoLogger) {
    logger.setContext(ReadingQueue.name);
    this.batcher = new Batcher<QueuedReading>({
      maxSize: BATCH_MAX_SIZE,
      maxWaitMs: BATCH_MAX_WAIT_MS,
      onFlush: (batch) => writer.write(batch),
      // The batch is lost: log enough to investigate. The messages were
      // already acknowledged to the broker, so MQTT will not redeliver them.
      onError: (err, batch) =>
        logger.error({ err, size: batch.length }, 'failed to store batch'),
    });
  }

  enqueue(item: QueuedReading): void {
    this.batcher.add(item);
  }

  /** On shutdown, write what is still waiting before the database closes. */
  async onModuleDestroy(): Promise<void> {
    await this.batcher.flush();
  }
}
