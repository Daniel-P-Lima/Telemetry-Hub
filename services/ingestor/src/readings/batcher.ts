export interface BatcherOptions<T> {
  /** Flush as soon as this many items are waiting. */
  maxSize: number;
  /** Flush at most this long after the first item of a batch arrived. */
  maxWaitMs: number;
  /** Writes one batch. Batches are flushed one at a time, in arrival order. */
  onFlush: (items: T[]) => Promise<void>;
  /** Called when onFlush fails; the batch is dropped after this. */
  onError: (error: unknown, items: T[]) => void;
}

/**
 * Groups items and hands them over in batches, by size or by time, whichever
 * comes first.
 *
 * One INSERT of 500 rows is far cheaper than 500 INSERTs of one row: fewer
 * round trips and one transaction. The time limit keeps latency bounded when
 * traffic is low (a single reading still reaches the database within
 * maxWaitMs, which matters for the live dashboard, FR-06).
 */
export class Batcher<T> {
  private items: T[] = [];
  private timer: NodeJS.Timeout | undefined;
  // Each flush waits for the previous one, so batches never overlap and are
  // written in order even when a size flush happens during a slow write.
  private chain: Promise<void> = Promise.resolve();

  constructor(private readonly options: BatcherOptions<T>) {}

  /** Number of items waiting for the next flush. */
  get size(): number {
    return this.items.length;
  }

  add(item: T): void {
    this.items.push(item);

    if (this.items.length >= this.options.maxSize) {
      void this.flush();
    } else if (!this.timer) {
      this.timer = setTimeout(() => void this.flush(), this.options.maxWaitMs);
    }
  }

  /**
   * Hands the waiting items to onFlush. Resolves when that batch and every
   * batch before it are done. Never rejects: failures go to onError.
   */
  flush(): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;

    if (this.items.length === 0) {
      return this.chain;
    }

    const batch = this.items;
    this.items = [];

    this.chain = this.chain
      .then(() => this.options.onFlush(batch))
      .catch((error: unknown) => this.options.onError(error, batch));

    return this.chain;
  }
}
