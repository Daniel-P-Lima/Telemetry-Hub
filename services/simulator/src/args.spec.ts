import { describe, expect, it } from 'vitest';
import {
  deviceId,
  MAX_DEVICES,
  parseDeviceCount,
  parseDuration,
} from './args.js';

describe('parseDuration', () => {
  it.each([
    ['500ms', 500],
    ['10s', 10_000],
    ['90s', 90_000],
    ['1m', 60_000],
  ])('parses %s as %i ms', (text, expected) => {
    expect(parseDuration(text)).toBe(expected);
  });

  it.each(['10', '10h', '-5s', '1.5s', '0s', '', ' 10s', '10s ', 'abc', '10S'])(
    'rejects %j',
    (text) => {
      expect(() => parseDuration(text)).toThrow();
    },
  );

  it('names the bad value in the error message', () => {
    expect(() => parseDuration('10h')).toThrow(/"10h"/);
  });
});

describe('parseDeviceCount', () => {
  it.each([
    ['1', 1],
    ['50', 50],
    [String(MAX_DEVICES), MAX_DEVICES],
  ])('parses %s', (text, expected) => {
    expect(parseDeviceCount(text)).toBe(expected);
  });

  it.each(['0', '-1', '2.5', 'abc', '', String(MAX_DEVICES + 1)])(
    'rejects %j',
    (text) => {
      expect(() => parseDeviceCount(text)).toThrow();
    },
  );
});

describe('deviceId', () => {
  it('pads the number to three digits', () => {
    expect(deviceId('sim', 7)).toBe('sim-007');
    expect(deviceId('room', 120)).toBe('room-120');
  });
});
