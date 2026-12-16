<script setup lang="ts">
import { computed } from 'vue';
import { formatAgo, HOT_THRESHOLD_C, isHot, type DeviceState } from '../fleet';

const props = defineProps<{
  device: DeviceState;
  now: number;
  selected: boolean;
}>();

const emit = defineEmits<{ select: [id: string] }>();

const hot = computed(() => isHot(props.device));
const reading = computed(() => props.device.lastReading);
const ago = computed(() => formatAgo(props.device.lastSeenAt, props.now));
</script>

<template>
  <button
    type="button"
    class="card"
    :class="{ hot, offline: !device.online, selected }"
    :aria-pressed="selected"
    data-test="device-card"
    @click="emit('select', device.id)"
  >
    <header class="card-header">
      <span class="name">{{ device.name }}</span>
      <span
        class="status"
        :class="device.online ? 'on' : 'off'"
        data-test="status"
      >
        {{ device.online ? 'Online' : 'Offline' }}
      </span>
    </header>

    <template v-if="reading">
      <p class="temperature" data-test="temperature">
        {{ reading.temperatureC.toFixed(1) }}<span class="unit">°C</span>
      </p>
      <p v-if="hot" class="alert" data-test="alert">
        Above {{ HOT_THRESHOLD_C }} °C
      </p>
      <dl class="metrics">
        <div>
          <dt>Humidity</dt>
          <dd>{{ reading.humidityPct.toFixed(0) }}%</dd>
        </div>
        <div>
          <dt>Power</dt>
          <dd>{{ reading.powerW.toFixed(0) }} W</dd>
        </div>
      </dl>
    </template>
    <p v-else class="empty">No readings yet</p>

    <footer class="card-footer">
      <span>{{ device.id }}</span>
      <span>{{ ago }}</span>
    </footer>
  </button>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 1rem;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.2s,
    background-color 0.2s,
    box-shadow 0.2s;
}
.card:hover {
  border-color: var(--border-strong);
}
.card.selected {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px var(--accent-soft);
}
.card.hot {
  border-color: var(--danger);
  background: var(--danger-soft);
}
/* After .hot, so a selected red card still shows it is selected. */
.card.selected {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.card.offline {
  opacity: 0.6;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
}
.name {
  font-weight: 600;
}
.status {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.75rem;
  color: var(--muted);
}
.status::before {
  content: '';
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background: currentColor;
}
.status.on {
  color: var(--ok);
}

.temperature {
  margin: 0;
  font-size: 2.25rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}
.hot .temperature {
  color: var(--danger);
}
.unit {
  margin-left: 0.15rem;
  font-size: 1rem;
  font-weight: 500;
  color: var(--muted);
}
.alert {
  margin: 0;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--danger);
}

.metrics {
  display: flex;
  gap: 1.5rem;
  margin: 0;
}
.metrics dt {
  font-size: 0.7rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--muted);
}
.metrics dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
}

.empty {
  margin: 0.75rem 0;
  color: var(--muted);
}

.card-footer {
  display: flex;
  justify-content: space-between;
  font-size: 0.75rem;
  color: var(--muted);
}
</style>
