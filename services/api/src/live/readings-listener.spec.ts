import { reconnectDelay, RECONNECT_MAX_MS } from './readings-listener.js';

describe('reconnectDelay', () => {
  it.each([
    [0, 1_000],
    [1, 2_000],
    [2, 4_000],
    [4, 16_000],
    [5, RECONNECT_MAX_MS],
    [50, RECONNECT_MAX_MS],
  ])('waits %i attempts → %i ms', (attempt, expected) => {
    expect(reconnectDelay(attempt)).toBe(expected);
  });
});
