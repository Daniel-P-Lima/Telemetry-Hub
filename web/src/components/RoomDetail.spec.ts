import { mount } from '@vue/test-utils';
import RoomDetail from './RoomDetail.vue';
import type { DeviceState } from '../fleet';

const NOW = Date.parse('2026-12-16T18:00:00.000Z');

function device(overrides: Partial<DeviceState> = {}): DeviceState {
  return {
    id: 'sim-003',
    name: 'Cold room 3',
    store: { id: 's1', name: 'Demo Supermarket', code: 'DEMO-01' },
    online: true,
    lastSeenAt: NOW - 3_000,
    lastReading: {
      ts: '2026-12-16T17:59:57.000Z',
      receivedAt: '2026-12-16T17:59:57.000Z',
      temperatureC: 10.84,
      humidityPct: 86.2,
      powerW: 350.4,
    },
    ...overrides,
  };
}

const mountDetail = (d: DeviceState) =>
  mount(RoomDetail, {
    props: { device: d, now: NOW },
    slots: { default: '<div data-test="chart-slot" />' },
  });

describe('RoomDetail', () => {
  it('explains a warm room in plain words, with its readings', () => {
    const detail = mountDetail(device());

    expect(detail.find('[data-test="status"]').text()).toBe(
      'Too warm. Above the 8 °C limit. Check the door and the cooling.',
    );
    expect(detail.find('[data-test="temperature"]').text()).toBe('10.8°C');
    expect(detail.text()).toContain('86%');
    expect(detail.text()).toContain('350 W');
    expect(detail.find('[data-test="ago"]').text()).toBe('3 s ago');
  });

  it('says a silent room shows its last reading', () => {
    const detail = mountDetail(
      device({ online: false, lastSeenAt: NOW - 240_000 }),
    );

    expect(detail.find('[data-test="status"]').text()).toContain('No signal.');
    expect(detail.find('[data-test="ago"]').text()).toBe('4 min ago');
  });

  it('shows only the status for a room that never reported', () => {
    const detail = mountDetail(device({ lastReading: null, lastSeenAt: null }));

    expect(detail.find('[data-test="status"]').text()).toContain('Waiting.');
    expect(detail.find('[data-test="temperature"]').exists()).toBe(false);
  });

  it('shows the chart passed in its slot', () => {
    expect(
      mountDetail(device()).find('[data-test="chart-slot"]').exists(),
    ).toBe(true);
  });
});
