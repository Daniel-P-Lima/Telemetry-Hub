import { mount } from '@vue/test-utils';
import RoomTile from './RoomTile.vue';
import type { DeviceState } from '../fleet';

const NOW = Date.parse('2026-12-16T18:00:00.000Z');

function device(overrides: Partial<DeviceState> = {}): DeviceState {
  return {
    id: 'sim-001',
    name: 'Cold room 1',
    store: { id: 's1', name: 'Demo Supermarket', code: 'DEMO-01' },
    online: true,
    lastSeenAt: NOW - 12_000,
    lastReading: {
      ts: '2026-12-16T17:59:48.000Z',
      receivedAt: '2026-12-16T17:59:48.000Z',
      temperatureC: 4.26,
      humidityPct: 87.6,
      powerW: 349.8,
    },
    ...overrides,
  };
}

function withTemp(temperatureC: number, overrides: Partial<DeviceState> = {}) {
  const d = device(overrides);
  d.lastReading!.temperatureC = temperatureC;
  return d;
}

const mountTile = (d: DeviceState, selected = false) =>
  mount(RoomTile, { props: { device: d, selected } });

describe('RoomTile', () => {
  it('shows a cold room with its rounded temperature on the blue scale', () => {
    const tile = mountTile(device());

    expect(tile.classes()).toContain('ok');
    expect(tile.find('[data-test="temperature"]').text()).toBe('4.3°');
    expect(tile.attributes('style')).toContain('background');
    expect(tile.attributes('aria-label')).toBe(
      'Cold room 1: Cold enough, 4.3°C',
    );
  });

  it('turns red above 8 °C', () => {
    const tile = mountTile(withTemp(9.4));

    expect(tile.classes()).toContain('warm');
    expect(tile.attributes('aria-label')).toBe('Cold room 1: Too warm, 9.4°C');
  });

  it('shows "No signal" instead of a stale temperature', () => {
    const tile = mountTile(withTemp(9.4, { online: false }));

    expect(tile.classes()).toContain('offline');
    expect(tile.find('[data-test="temperature"]').text()).toBe('No signal');
  });

  it('shows a room that never reported as waiting', () => {
    const tile = mountTile(device({ lastReading: null, lastSeenAt: null }));

    expect(tile.classes()).toContain('waiting');
    expect(tile.text()).toContain('Waiting');
  });

  it('emits select with its id when clicked', async () => {
    const tile = mountTile(device());

    await tile.trigger('click');

    expect(tile.emitted('select')).toEqual([['sim-001']]);
  });

  it('marks the selected room', () => {
    expect(mountTile(device(), true).attributes('aria-pressed')).toBe('true');
  });
});
