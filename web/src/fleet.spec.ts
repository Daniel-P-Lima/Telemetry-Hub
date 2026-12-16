import {
  applyReading,
  fleetHeadline,
  formatAgo,
  fromSummary,
  isHot,
  isOnline,
  countByStatus,
  roomStatus,
  tileColor,
  type DeviceState,
} from './fleet';
import type { DeviceSummary, LiveReading } from './types';

const NOW = Date.parse('2026-12-16T18:00:00.000Z');

const summary: DeviceSummary = {
  id: 'sim-001',
  name: 'Cold room 1',
  store: { id: 's1', name: 'Demo Supermarket', code: 'DEMO-01' },
  online: true,
  lastReading: {
    ts: '2026-12-16T17:59:50.000Z',
    receivedAt: '2026-12-16T17:59:50.100Z',
    temperatureC: 4,
    humidityPct: 88,
    powerW: 40,
  },
};

function reading(ts: string, temperatureC = 5): LiveReading {
  return {
    deviceId: 'sim-001',
    ts,
    seq: 1,
    temperatureC,
    humidityPct: 87,
    powerW: 350,
  };
}

describe('fromSummary', () => {
  it('takes lastSeenAt from the last reading receivedAt', () => {
    expect(fromSummary(summary).lastSeenAt).toBe(
      Date.parse('2026-12-16T17:59:50.100Z'),
    );
  });

  it('has no lastSeenAt for a device without readings', () => {
    expect(fromSummary({ ...summary, lastReading: null }).lastSeenAt).toBe(
      null,
    );
  });
});

describe('applyReading', () => {
  const device = fromSummary(summary);

  it('replaces the last reading and marks the device seen now', () => {
    const next = applyReading(device, reading('2026-12-16T18:00:00Z', 9), NOW);

    expect(next.lastSeenAt).toBe(NOW);
    expect(next.online).toBe(true);
    expect(next.lastReading).toMatchObject({
      ts: '2026-12-16T18:00:00Z',
      temperatureC: 9,
      powerW: 350,
    });
  });

  it('does not change the original object', () => {
    applyReading(device, reading('2026-12-16T18:00:00Z'), NOW);

    expect(device.lastReading?.temperatureC).toBe(4);
  });

  it('ignores a reading older than the one shown', () => {
    const next = applyReading(device, reading('2026-12-16T17:00:00Z'), NOW);

    expect(next).toBe(device);
  });

  it('accepts the first reading of a device that had none', () => {
    const empty = fromSummary({ ...summary, lastReading: null });

    expect(
      applyReading(empty, reading('2026-12-16T18:00:00Z'), NOW).lastReading,
    ).not.toBeNull();
  });
});

describe('isOnline', () => {
  const at = (lastSeenAt: number | null): DeviceState => ({
    ...fromSummary(summary),
    lastSeenAt,
  });

  it.each([
    ['never seen', null, false],
    ['seen 59 s ago', NOW - 59_000, true],
    ['seen 60 s ago', NOW - 60_000, false],
  ])('when %s', (_case, lastSeenAt, expected) => {
    expect(isOnline(at(lastSeenAt), NOW)).toBe(expected);
  });
});

describe('isHot', () => {
  const withTemp = (temperatureC: number): DeviceSummary => ({
    ...summary,
    lastReading: { ...summary.lastReading!, temperatureC },
  });

  it.each([
    [7.9, false],
    [8, false],
    [8.1, true],
  ])('%s °C → %s', (temperature, expected) => {
    expect(isHot(withTemp(temperature))).toBe(expected);
  });

  it('is false without readings', () => {
    expect(isHot({ ...summary, lastReading: null })).toBe(false);
  });
});

describe('fleetHeadline', () => {
  const room = (n: number, temperatureC: number): DeviceSummary => ({
    ...summary,
    id: `sim-${n}`,
    name: `Cold room ${n}`,
    lastReading: { ...summary.lastReading!, temperatureC },
  });

  it.each([
    ['no rooms', [], 'No cold rooms registered yet'],
    ['one cold room', [room(1, 4)], 'The cold room is at or below 8 °C'],
    [
      'all cold',
      [room(1, 4), room(2, 5)],
      'All 2 cold rooms are at or below 8 °C',
    ],
    ['one warm', [room(1, 4), room(3, 11)], 'Cold room 3 is above 8 °C'],
    [
      'three warm',
      [room(1, 9), room(2, 9), room(3, 9)],
      '3 rooms are above 8 °C: Cold room 1, Cold room 2 and Cold room 3',
    ],
    [
      'five warm',
      [1, 2, 3, 4, 5].map((n) => room(n, 9)),
      '5 rooms are above 8 °C: Cold room 1, Cold room 2, Cold room 3 and 2 more',
    ],
  ])('%s', (_case, devices, expected) => {
    expect(fleetHeadline(devices)).toBe(expected);
  });
});

describe('roomStatus', () => {
  const at = (temperatureC: number, online = true): DeviceSummary => ({
    ...summary,
    online,
    lastReading: { ...summary.lastReading!, temperatureC },
  });

  it.each([
    ['a reporting room at 4 °C', at(4), 'ok'],
    ['a reporting room at exactly 8 °C', at(8), 'ok'],
    ['a reporting room at 9 °C', at(9), 'warm'],
    [
      'a silent room, even if its last reading was warm',
      at(9, false),
      'offline',
    ],
    [
      'a room that never reported',
      { ...summary, lastReading: null },
      'waiting',
    ],
  ])('%s is %s', (_case, device, expected) => {
    expect(roomStatus(device)).toBe(expected);
  });

  it('counts the rooms in each status', () => {
    expect(countByStatus([at(4), at(5), at(9), at(9, false)])).toEqual({
      ok: 2,
      warm: 1,
      offline: 1,
      waiting: 0,
    });
  });
});

describe('fleetHeadline with a silent warm room', () => {
  it('does not call a silent room warm, nor fine', () => {
    const silentWarm: DeviceSummary = {
      ...summary,
      online: false,
      lastReading: { ...summary.lastReading!, temperatureC: 11 },
    };

    expect(fleetHeadline([summary, silentWarm])).toBe(
      'No room is above 8 °C, but 1 room has no signal',
    );
  });
});

describe('tileColor', () => {
  it.each([
    [0, 'rgb(176 210 226)'],
    [8, 'rgb(238 243 245)'],
    [-5, 'rgb(176 210 226)'],
    [12, 'rgb(238 243 245)'],
  ])('%s °C → %s', (temperature, expected) => {
    expect(tileColor(temperature)).toBe(expected);
  });
});

describe('formatAgo', () => {
  it.each([
    [null, 'never'],
    [NOW - 500, 'just now'],
    [NOW + 3_000, 'just now'],
    [NOW - 12_000, '12 s ago'],
    [NOW - 180_000, '3 min ago'],
    [NOW - 2 * 3_600_000, '2 h ago'],
  ])('%s → %s', (lastSeenAt, expected) => {
    expect(formatAgo(lastSeenAt, NOW)).toBe(expected);
  });
});
