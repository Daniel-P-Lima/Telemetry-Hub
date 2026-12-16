import { toLiveReading } from './live-reading.js';

const payload = {
  version: 1,
  device_id: 'sim-001',
  ts: Date.parse('2026-12-16T18:00:00.000Z'),
  seq: 42,
  temperature_c: 4.1,
  humidity_pct: 87.5,
  power_w: 350,
};

describe('toLiveReading', () => {
  it('converts the NOTIFY payload to camelCase with an ISO ts', () => {
    expect(toLiveReading(JSON.stringify(payload))).toEqual({
      deviceId: 'sim-001',
      ts: '2026-12-16T18:00:00.000Z',
      seq: 42,
      temperatureC: 4.1,
      humidityPct: 87.5,
      powerW: 350,
    });
  });

  it.each([
    ['text that is not JSON', 'not json'],
    ['JSON null', 'null'],
    [
      'a reading without device_id',
      JSON.stringify({ ...payload, device_id: undefined }),
    ],
    [
      'a ts that is not a number',
      JSON.stringify({ ...payload, ts: '2026-12-16' }),
    ],
    [
      'a missing measurement',
      JSON.stringify({ ...payload, power_w: undefined }),
    ],
  ])('returns null for %s', (_case, text) => {
    expect(toLiveReading(text)).toBeNull();
  });
});
