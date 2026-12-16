<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  onMounted,
  onUnmounted,
  ref,
  watch,
} from 'vue';
import DeviceCard from './components/DeviceCard.vue';

// ECharts is most of the bundle. Loading the chart on demand puts it in its
// own file, so the cards show up before the chart library has downloaded.
const TemperatureChart = defineAsyncComponent(
  () => import('./components/TemperatureChart.vue'),
);
import { isHot } from './fleet';
import { useFleet } from './useFleet';

const fleet = useFleet();
const { devices, now, status, error, loaded } = fleet;

onMounted(() => void fleet.start());
onUnmounted(() => fleet.stop());

const selectedId = ref<string | null>(null);
const selected = computed(
  () => devices.value.find((d) => d.id === selectedId.value) ?? null,
);

// Show the first room's chart as soon as the list arrives.
watch(devices, (list) => {
  if (selectedId.value === null && list.length > 0) {
    selectedId.value = list[0]!.id;
  }
});

const onlineCount = computed(
  () => devices.value.filter((d) => d.online).length,
);
const hotCount = computed(() => devices.value.filter(isHot).length);

const statusLabel = computed(
  () =>
    ({
      connecting: 'Connecting…',
      live: 'Live',
      reconnecting: 'Reconnecting…',
    })[status.value],
);
</script>

<template>
  <div class="page">
    <header class="top">
      <div>
        <h1>Cold rooms</h1>
        <p class="summary" v-if="loaded">
          {{ onlineCount }} of {{ devices.length }} online
          <span v-if="hotCount > 0" class="hot-count">
            · {{ hotCount }} above 8 °C
          </span>
        </p>
      </div>
      <span class="stream" :class="status" data-test="stream-status">
        {{ statusLabel }}
      </span>
    </header>

    <p v-if="error" class="error" role="alert">
      Could not reach the API: {{ error }}
    </p>

    <TemperatureChart
      v-if="selected"
      :device-id="selected.id"
      :device-name="selected.name"
      :fleet="fleet"
    />

    <p v-if="loaded && devices.length === 0" class="empty">
      No devices registered. Run
      <code>npm run db:seed -w @telemetry-hub/db</code>.
    </p>

    <main class="grid">
      <DeviceCard
        v-for="device in devices"
        :key="device.id"
        :device="device"
        :now="now"
        :selected="device.id === selectedId"
        @select="selectedId = $event"
      />
    </main>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  max-width: 1280px;
  margin: 0 auto;
  padding: 1.5rem;
}
.top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
}
h1 {
  margin: 0;
  font-size: 1.5rem;
}
.summary {
  margin: 0.25rem 0 0;
  color: var(--muted);
}
.hot-count {
  color: var(--danger);
  font-weight: 600;
}

.stream {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.3rem 0.75rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  font-size: 0.85rem;
  color: var(--muted);
}
.stream::before {
  content: '';
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background: currentColor;
}
.stream.live {
  color: var(--ok);
}
.stream.reconnecting {
  color: var(--warn);
}

.error {
  margin: 0;
  padding: 0.75rem 1rem;
  border-radius: 8px;
  background: var(--danger-soft);
  color: var(--danger);
}
.empty {
  color: var(--muted);
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 1rem;
}
</style>
