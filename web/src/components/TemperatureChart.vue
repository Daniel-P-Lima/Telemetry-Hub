<script setup lang="ts">
import { computed, onUnmounted, shallowRef, watch } from 'vue';
import { use } from 'echarts/core';
import { LineChart } from 'echarts/charts';
import {
  GridComponent,
  MarkLineComponent,
  TooltipComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import VChart from 'vue-echarts';
import { fetchHistory } from '../api';
import {
  appendReading,
  breakGaps,
  historyToPoints,
  type Point,
} from '../chart-series';
import { HOT_THRESHOLD_C } from '../fleet';
import type { Fleet } from '../useFleet';
import type { LiveReading } from '../types';

// Registers only the ECharts parts this chart uses, so the bundle does not
// carry every chart type.
use([
  LineChart,
  GridComponent,
  TooltipComponent,
  MarkLineComponent,
  CanvasRenderer,
]);

const props = defineProps<{
  deviceId: string;
  deviceName: string;
  fleet: Pick<Fleet, 'onReading' | 'onReconnect'>;
}>();

// shallowRef: the array is replaced, never changed in place, so Vue does not
// need to make every point reactive.
const points = shallowRef<Point[]>([]);
const loading = shallowRef(true);
const error = shallowRef<string | null>(null);

// Readings that arrive while the history is loading wait here, so none is
// lost between the history request and the first live update.
let pending: LiveReading[] = [];
let requestId = 0;

async function loadHistory(): Promise<void> {
  const id = ++requestId;
  loading.value = true;
  pending = [];
  try {
    const history = await fetchHistory(props.deviceId, '10s');
    if (id !== requestId) return; // another room was selected meanwhile
    let next = historyToPoints(history);
    for (const reading of pending)
      next = appendReading(next, reading, Date.now());
    points.value = next;
    error.value = null;
  } catch (err) {
    if (id !== requestId) return;
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    if (id === requestId) {
      loading.value = false;
      pending = [];
    }
  }
}

const stopReadings = props.fleet.onReading((reading) => {
  if (reading.deviceId !== props.deviceId) return;
  if (loading.value) {
    pending.push(reading);
  } else {
    points.value = appendReading(points.value, reading, Date.now());
  }
});
const stopReconnect = props.fleet.onReconnect(() => void loadHistory());
onUnmounted(() => {
  stopReadings();
  stopReconnect();
});

watch(
  () => props.deviceId,
  () => {
    points.value = [];
    void loadHistory();
  },
  { immediate: true },
);

const option = computed(() => ({
  animation: false,
  grid: { left: 48, right: 24, top: 24, bottom: 32 },
  tooltip: {
    trigger: 'axis',
    valueFormatter: (value: number) => `${value.toFixed(1)} °C`,
  },
  xAxis: { type: 'time' },
  yAxis: {
    type: 'value',
    name: '°C',
    scale: true,
    // Keep the 8 °C line in view even when the room is cold.
    max: (extent: { max: number }) =>
      Math.ceil(Math.max(extent.max, HOT_THRESHOLD_C) + 1),
  },
  series: [
    {
      name: props.deviceName,
      type: 'line',
      data: breakGaps(points.value),
      showSymbol: false,
      lineStyle: { width: 2, color: '#3b82f6' },
      itemStyle: { color: '#3b82f6' },
      markLine: {
        symbol: 'none',
        silent: true,
        lineStyle: { color: '#ef4444', type: 'dashed' },
        label: { formatter: `${HOT_THRESHOLD_C} °C`, color: '#ef4444' },
        data: [{ yAxis: HOT_THRESHOLD_C }],
      },
    },
  ],
}));
</script>

<template>
  <section class="chart-panel" data-test="chart">
    <header>
      <h2>{{ deviceName }}</h2>
      <span class="hint">Temperature · last hour · live</span>
    </header>
    <p v-if="error" class="error">Could not load the history: {{ error }}</p>
    <p v-else-if="!loading && points.length === 0" class="hint">
      No readings in the last hour.
    </p>
    <VChart class="chart" :option="option" :loading="loading" autoresize />
  </section>
</template>

<style scoped>
.chart-panel {
  padding: 1rem 1.25rem;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface);
}
header {
  display: flex;
  align-items: baseline;
  gap: 0.75rem;
}
h2 {
  margin: 0;
  font-size: 1.1rem;
}
.hint {
  color: var(--muted);
  font-size: 0.85rem;
}
.error {
  color: var(--danger);
}
.chart {
  height: 320px;
}
</style>
