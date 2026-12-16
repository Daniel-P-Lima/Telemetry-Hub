import { isOnline, ONLINE_WINDOW_MS } from './device-status.js';

const NOW = Date.parse('2026-12-16T12:00:00.000Z');
const secondsAgo = (s: number) => new Date(NOW - s * 1000);

describe('isOnline', () => {
  it.each([
    ['never sent a reading', null, false],
    ['sent one just now', secondsAgo(0), true],
    ['sent one 59 s ago', secondsAgo(59), true],
    ['sent one exactly 60 s ago', secondsAgo(ONLINE_WINDOW_MS / 1000), false],
    ['sent one 5 min ago', secondsAgo(300), false],
  ])('when the device %s', (_case, lastSeenAt, expected) => {
    expect(isOnline(lastSeenAt, NOW)).toBe(expected);
  });
});
