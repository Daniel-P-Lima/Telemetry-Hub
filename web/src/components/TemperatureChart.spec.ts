import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import TemperatureChart from './TemperatureChart.vue';
import { fetchHistory } from '../api';
import type { DeviceHistory, LiveReading } from '../types';

// The real chart draws on a canvas, which the test DOM does not have. This
// stand-in only keeps the `option` prop, which is what the test checks.
vi.mock('vue-echarts', () => ({
  default: defineComponent({
    name: 'VChart',
    props: { option: Object, loading: Boolean, autoresize: Boolean },
    setup: () => () => h('div'),
  }),
}));
vi.mock('../api', () => ({ fetchHistory: vi.fn() }));

const fetchHistoryMock = vi.mocked(fetchHistory);
const NOW = Date.now();

function history(deviceId: string, temps: number[]): DeviceHistory {
  return {
    deviceId,
    bucket: '10s',
    from: new Date(NOW - 3_600_000).toISOString(),
    to: new Date(NOW).toISOString(),
    points: temps.map((t, i) => ({
      ts: new Date(NOW - (temps.length - i) * 10_000).toISOString(),
      count: 1,
      temperatureC: { avg: t, min: t, max: t },
      humidityPct: { avg: 88, min: 88, max: 88 },
      powerW: { avg: 40, min: 40, max: 40 },
    })),
  };
}

function reading(deviceId: string, temperatureC: number): LiveReading {
  return {
    deviceId,
    ts: new Date(NOW).toISOString(),
    seq: 1,
    temperatureC,
    humidityPct: 88,
    powerW: 40,
  };
}

// A tiny fleet: the test calls `push` and `reconnect` by hand.
function fakeFleet() {
  const readings = new Set<(r: LiveReading) => void>();
  const reconnects = new Set<() => void>();
  return {
    onReading: (l: (r: LiveReading) => void) => {
      readings.add(l);
      return () => readings.delete(l);
    },
    onReconnect: (l: () => void) => {
      reconnects.add(l);
      return () => reconnects.delete(l);
    },
    push: (r: LiveReading) => readings.forEach((l) => l(r)),
    reconnect: () => reconnects.forEach((l) => l()),
    listeners: () => readings.size + reconnects.size,
  };
}

function mountChart(fleet = fakeFleet(), deviceId = 'sim-001') {
  const wrapper = mount(TemperatureChart, {
    props: { deviceId, deviceName: 'Cold room 1', fleet },
  });
  const temps = () =>
    (
      wrapper.findComponent({ name: 'VChart' }).props('option') as {
        series: { data: [number, number][] }[];
      }
    ).series[0]!.data.map(([, t]) => t);
  return { wrapper, fleet, temps };
}

beforeEach(() => {
  fetchHistoryMock.mockReset();
});

describe('TemperatureChart', () => {
  it('draws the last hour in 10s buckets', async () => {
    fetchHistoryMock.mockResolvedValue(history('sim-001', [4, 5]));
    const { temps } = mountChart();
    await flushPromises();

    expect(fetchHistoryMock).toHaveBeenCalledWith('sim-001', '10s');
    expect(temps()).toEqual([4, 5]);
  });

  it('appends live readings of its device only', async () => {
    fetchHistoryMock.mockResolvedValue(history('sim-001', [4]));
    const { fleet, temps } = mountChart();
    await flushPromises();

    fleet.push(reading('sim-001', 6));
    fleet.push(reading('sim-002', 99));
    await flushPromises();

    expect(temps()).toEqual([4, 6]);
  });

  it('keeps readings that arrive while the history loads', async () => {
    let resolve!: (h: DeviceHistory) => void;
    fetchHistoryMock.mockReturnValue(new Promise((r) => (resolve = r)));
    const { fleet, temps } = mountChart();

    fleet.push(reading('sim-001', 7));
    resolve(history('sim-001', [4]));
    await flushPromises();

    expect(temps()).toEqual([4, 7]);
  });

  it('loads the history again when the stream reconnects', async () => {
    fetchHistoryMock.mockResolvedValue(history('sim-001', [4]));
    const { fleet, temps } = mountChart();
    await flushPromises();

    fetchHistoryMock.mockResolvedValue(history('sim-001', [4, 5, 6]));
    fleet.reconnect();
    await flushPromises();

    expect(temps()).toEqual([4, 5, 6]);
  });

  it('loads the new device when the selection changes', async () => {
    fetchHistoryMock.mockResolvedValue(history('sim-001', [4]));
    const { wrapper, temps } = mountChart();
    await flushPromises();

    fetchHistoryMock.mockResolvedValue(history('sim-002', [9]));
    await wrapper.setProps({ deviceId: 'sim-002' });
    await flushPromises();

    expect(fetchHistoryMock).toHaveBeenLastCalledWith('sim-002', '10s');
    expect(temps()).toEqual([9]);
  });

  it.each([
    ['a cold room', [3, 5.6], 9],
    ['a warm room', [4, 11.7], 13],
  ])(
    'tints only the range above 8 °C for %s',
    async (_case, temps, expectedTop) => {
      fetchHistoryMock.mockResolvedValue(history('sim-001', temps));
      const { wrapper } = mountChart();
      await flushPromises();

      const option = wrapper
        .findComponent({ name: 'VChart' })
        .props('option') as {
        yAxis: { max: number };
        series: {
          markArea: { data: [{ yAxis: number }, { yAxis: number }][] };
        }[];
      };
      expect(option.yAxis.max).toBe(expectedTop);
      expect(option.series[0]!.markArea.data[0]).toEqual([
        { yAxis: 8 },
        { yAxis: expectedTop },
      ]);
    },
  );

  it('formats the tooltip value, including the null of a gap', async () => {
    fetchHistoryMock.mockResolvedValue(history('sim-001', [4]));
    const { wrapper } = mountChart();
    await flushPromises();

    const { tooltip } = wrapper
      .findComponent({ name: 'VChart' })
      .props('option') as {
      tooltip: { valueFormatter: (value: unknown) => string };
    };
    expect(tooltip.valueFormatter(4.26)).toBe('4.3 °C');
    expect(tooltip.valueFormatter(null)).toBe('No reading');
  });

  it('shows an error when the history fails', async () => {
    fetchHistoryMock.mockRejectedValue(new Error('GET failed: 500'));
    const { wrapper } = mountChart();
    await flushPromises();

    expect(wrapper.text()).toContain('The last hour could not be loaded');
  });

  it('stops listening when removed', async () => {
    fetchHistoryMock.mockResolvedValue(history('sim-001', [4]));
    const { wrapper, fleet } = mountChart();
    await flushPromises();

    wrapper.unmount();

    expect(fleet.listeners()).toBe(0);
  });
});
