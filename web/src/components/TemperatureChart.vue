<script setup lang="ts">
import { computed, onUnmounted, shallowRef, watch } from 'vue';
import { use } from 'echarts/core';
import { LineChart } from 'echarts/charts';
import {
  GridComponent,
  MarkAreaComponent,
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
  MarkAreaComponent,
  CanvasRenderer,
]);

// ECharts draws on a canvas and cannot read CSS variables: these repeat the
// palette in style.css.
const COLORS = {
  ink: '#16242e',
  steel: '#5e717c',
  line: '#cfdae0',
  glacier: '#2f7fa3',
  alarm: '#c8322b',
  alarmSoft: 'rgba(200, 50, 43, 0.08)',
};
const FONT = "'Archivo Variable', Arial, sans-serif";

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

// Top of the y axis: above the warmest point and never below the limit, so
// the 8 °C line is always in view. The red band uses it too: in markArea,
// 'max' would mean the data's maximum, which is below the limit when the
// room stays cold, and the band would cover safe temperatures.
const axisTop = computed(() => {
  const warmest = Math.max(HOT_THRESHOLD_C, ...points.value.map(([, t]) => t));
  return Math.ceil(warmest + 1);
});

const option = computed(() => ({
  animation: false,
  textStyle: { fontFamily: FONT, color: COLORS.steel },
  grid: { left: 36, right: 16, top: 16, bottom: 28 },
  tooltip: {
    trigger: 'axis',
    // The pointer can rest on a gap, where breakGaps put a null. A throw here
    // happens inside ECharts' render and leaves the chart unable to update.
    valueFormatter: (value: unknown) =>
      typeof value === 'number' ? `${value.toFixed(1)} °C` : 'No reading',
    textStyle: { fontFamily: FONT, color: COLORS.ink },
  },
  xAxis: {
    type: 'time',
    axisLine: { lineStyle: { color: COLORS.line } },
    axisLabel: { color: COLORS.steel, hideOverlap: true },
    splitLine: { show: false },
  },
  yAxis: {
    type: 'value',
    scale: true,
    max: axisTop.value,
    axisLabel: { color: COLORS.steel, formatter: '{value}°' },
    splitLine: { lineStyle: { color: COLORS.line, opacity: 0.6 } },
  },
  series: [
    {
      name: props.deviceName,
      type: 'line',
      data: breakGaps(points.value),
      showSymbol: false,
      lineStyle: { width: 2, color: COLORS.glacier },
      itemStyle: { color: COLORS.glacier },
      // Everything above the limit is tinted, so time spent too warm shows
      // as line inside the red band.
      markArea: {
        silent: true,
        itemStyle: { color: COLORS.alarmSoft },
        data: [[{ yAxis: HOT_THRESHOLD_C }, { yAxis: axisTop.value }]],
      },
      markLine: {
        symbol: 'none',
        silent: true,
        lineStyle: { color: COLORS.alarm, type: 'solid', width: 1 },
        label: {
          formatter: `${HOT_THRESHOLD_C} °C limit`,
          position: 'insideEndTop',
          color: COLORS.alarm,
          fontFamily: FONT,
        },
        data: [{ yAxis: HOT_THRESHOLD_C }],
      },
    },
  ],
}));
</script>

<template>
  <figure class="chart-panel" data-test="chart">
    <figcaption class="hint">
      Last hour. The red band is above the limit. New readings appear as they
      arrive.
    </figcaption>
    <p v-if="error" class="error">
      The last hour could not be loaded ({{ error }}). New readings still
      appear.
    </p>
    <p v-else-if="!loading && points.length === 0" class="hint">
      This room sent no readings in the last hour.
    </p>
    <VChart
      class="chart"
      :option="option"
      :loading="loading"
      :loading-options="{ text: '', color: COLORS.glacier }"
      autoresize
    />
  </figure>
</template>

<style scoped>
.chart-panel {
  margin: 0;
}
.hint {
  margin: 0;
  font-size: var(--step--1);
  color: var(--steel);
}
.error {
  margin: 0.5rem 0 0;
  font-size: var(--step--1);
  color: var(--alarm);
}
.chart {
  height: 280px;
  margin-top: 0.25rem;
}
</style>
