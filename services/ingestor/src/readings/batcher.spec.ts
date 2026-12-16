import { Batcher, type BatcherOptions } from './batcher.js';

function createBatcher(overrides: Partial<BatcherOptions<number>> = {}) {
  const onFlush = vi.fn<(items: number[]) => Promise<void>>(() =>
    Promise.resolve(),
  );
  const onError = vi.fn();
  const batcher = new Batcher<number>({
    maxSize: 3,
    maxWaitMs: 500,
    onFlush,
    onError,
    ...overrides,
  });
  return { batcher, onFlush, onError };
}

describe('Batcher', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('flushes as soon as maxSize items are waiting', () => {
    const { batcher, onFlush } = createBatcher();

    batcher.add(1);
    batcher.add(2);
    expect(onFlush).not.toHaveBeenCalled();

    batcher.add(3);
    return vi.waitFor(() => expect(onFlush).toHaveBeenCalledWith([1, 2, 3]));
  });

  it('flushes a partial batch after maxWaitMs', async () => {
    const { batcher, onFlush } = createBatcher();

    batcher.add(1);
    await vi.advanceTimersByTimeAsync(499);
    expect(onFlush).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(onFlush).toHaveBeenCalledWith([1]);
  });

  it('starts the timer at the first item of a batch, not at every item', async () => {
    const { batcher, onFlush } = createBatcher();

    batcher.add(1);
    await vi.advanceTimersByTimeAsync(300);
    batcher.add(2);
    await vi.advanceTimersByTimeAsync(200);

    expect(onFlush).toHaveBeenCalledWith([1, 2]);
  });

  it('does not flush when nothing is waiting', async () => {
    const { batcher, onFlush } = createBatcher();

    await batcher.flush();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(onFlush).not.toHaveBeenCalled();
  });

  it('writes batches one at a time, in order', async () => {
    const order: string[] = [];
    let releaseFirst!: () => void;
    const onFlush = vi.fn((items: number[]) => {
      order.push(`start ${items.join(',')}`);
      const done =
        items[0] === 1
          ? new Promise<void>((resolve) => (releaseFirst = resolve))
          : Promise.resolve();
      return done.then(() => {
        order.push(`end ${items.join(',')}`);
      });
    });
    const { batcher } = createBatcher({ maxSize: 2, onFlush });

    batcher.add(1);
    batcher.add(2); // first batch starts and blocks
    batcher.add(3);
    batcher.add(4); // second batch must wait for the first
    await vi.advanceTimersByTimeAsync(0);
    expect(order).toEqual(['start 1,2']);

    releaseFirst();
    await batcher.flush();

    expect(order).toEqual(['start 1,2', 'end 1,2', 'start 3,4', 'end 3,4']);
  });

  it('reports a failed batch and keeps working', async () => {
    const error = new Error('database down');
    const onFlush = vi
      .fn<(items: number[]) => Promise<void>>()
      .mockRejectedValueOnce(error)
      .mockResolvedValue(undefined);
    const { batcher, onError } = createBatcher({ onFlush });

    batcher.add(1);
    await batcher.flush();
    batcher.add(2);
    await batcher.flush();

    expect(onError).toHaveBeenCalledWith(error, [1]);
    expect(onFlush).toHaveBeenLastCalledWith([2]);
  });

  it('flush() drains the waiting items immediately (used on shutdown)', async () => {
    const { batcher, onFlush } = createBatcher();

    batcher.add(1);
    await batcher.flush();

    expect(onFlush).toHaveBeenCalledWith([1]);
    expect(batcher.size).toBe(0);
  });
});
