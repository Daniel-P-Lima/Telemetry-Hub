import { mount } from '@vue/test-utils';
import DeviceCard from './DeviceCard.vue';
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

function mountCard(d: DeviceState, selected = false) {
  return mount(DeviceCard, { props: { device: d, now: NOW, selected } });
}

describe('DeviceCard', () => {
  it('shows the readings, rounded, and the online status', () => {
    const card = mountCard(device());

    expect(card.find('[data-test="temperature"]').text()).toBe('4.3°C');
    expect(card.text()).toContain('88%');
    expect(card.text()).toContain('350 W');
    expect(card.find('[data-test="status"]').text()).toBe('Online');
    expect(card.text()).toContain('Updated 12 s ago');
    expect(card.classes()).not.toContain('hot');
  });

  it('turns red with an alert above 8 °C', () => {
    const hot = device();
    hot.lastReading!.temperatureC = 9.4;
    const card = mountCard(hot);

    expect(card.classes()).toContain('hot');
    expect(card.find('[data-test="alert"]').text()).toBe('Above 8 °C');
  });

  it('shows an offline device dimmed', () => {
    const card = mountCard(device({ online: false }));

    expect(card.classes()).toContain('offline');
    expect(card.find('[data-test="status"]').text()).toBe('Offline');
    expect(card.text()).toContain('Last reading 12 s ago');
  });

  it('shows a device without readings', () => {
    const card = mountCard(device({ lastReading: null, lastSeenAt: null }));

    expect(card.text()).toContain('No readings yet');
    expect(card.find('[data-test="temperature"]').exists()).toBe(false);
  });

  it('emits select with its id when clicked', async () => {
    const card = mountCard(device());

    await card.trigger('click');

    expect(card.emitted('select')).toEqual([['sim-001']]);
  });

  it('marks the selected card', () => {
    const card = mountCard(device(), true);

    expect(card.classes()).toContain('selected');
    expect(card.attributes('aria-pressed')).toBe('true');
  });
});
