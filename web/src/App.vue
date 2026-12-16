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
import { fleetHeadline, isHot } from './fleet';
import { useFleet } from './useFleet';

// ECharts is most of the bundle. Loading the chart on demand puts it in its
// own file, so the rooms show up before the chart library has downloaded.
const TemperatureChart = defineAsyncComponent(
  () => import('./components/TemperatureChart.vue'),
);

const fleet = useFleet();
const { devices, now, status, error, loaded } = fleet;

onMounted(() => void fleet.start());
onUnmounted(() => fleet.stop());

const selectedId = ref<string | null>(null);
const selected = computed(
  () => devices.value.find((d) => d.id === selectedId.value) ?? null,
);

// Open on the room that needs attention: the first warm one, else the first.
watch(devices, (list) => {
  if (selectedId.value === null && list.length > 0) {
    selectedId.value = (list.find(isHot) ?? list[0]!).id;
  }
});

const storeName = computed(() => devices.value[0]?.store.name ?? '');
const headline = computed(() => fleetHeadline(devices.value));
const anyHot = computed(() => devices.value.some(isHot));
const onlineCount = computed(
  () => devices.value.filter((d) => d.online).length,
);

const statusLabel = computed(
  () =>
    ({
      connecting: 'Connecting',
      live: 'Live',
      reconnecting: 'Reconnecting',
    })[status.value],
);
</script>

<template>
  <div class="page">
    <header class="top">
      <div class="titles">
        <p class="store">{{ storeName || 'Cold rooms' }}</p>
        <h1 v-if="loaded" :class="{ alarm: anyHot }" data-test="headline">
          {{ headline }}
        </h1>
        <h1 v-else>Cold rooms</h1>
        <p v-if="loaded && devices.length > 0" class="reporting">
          {{ onlineCount }} of {{ devices.length }} rooms reporting
        </p>
      </div>
      <p
        class="stream"
        :class="status"
        data-test="stream-status"
        aria-live="polite"
      >
        {{ statusLabel }}
      </p>
    </header>

    <p v-if="error" class="error" role="alert">
      The dashboard cannot reach the API ({{ error }}). It keeps retrying; check
      that the API is running.
    </p>

    <p v-if="loaded && devices.length === 0" class="empty">
      Register the demo rooms with
      <code>npm run db:seed -w @telemetry-hub/db</code>, then start the
      simulator.
    </p>

    <main class="layout">
      <section class="rooms" aria-label="Cold rooms">
        <DeviceCard
          v-for="device in devices"
          :key="device.id"
          :device="device"
          :now="now"
          :selected="device.id === selectedId"
          @select="selectedId = $event"
        />
      </section>

      <aside v-if="selected" class="detail">
        <TemperatureChart
          :device-id="selected.id"
          :device-name="selected.name"
          :fleet="fleet"
        />
      </aside>
    </main>
  </div>
</template>

<style scoped>
.page {
  max-width: 1440px;
  margin: 0 auto;
  padding: 2rem clamp(1rem, 3vw, 2.5rem) 3rem;
}

.top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1.5rem;
  margin-bottom: 1.75rem;
}
.store,
.reporting {
  margin: 0;
  color: var(--steel);
}
h1 {
  margin: 0.15rem 0 0.25rem;
  max-width: 48ch;
  text-wrap: balance;
  font-size: var(--step-2);
  font-weight: 700;
  font-stretch: 85%;
  line-height: 1.15;
}
h1.alarm {
  color: var(--alarm);
}

.stream {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  margin: 0.2rem 0 0;
  font-size: var(--step--1);
  font-weight: 600;
  color: var(--steel);
  white-space: nowrap;
}
.stream::before {
  content: '';
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 50%;
  background: currentColor;
}
.stream.live {
  color: var(--signal);
}
.stream.reconnecting {
  color: var(--amber);
}

.error {
  margin: 0 0 1.25rem;
  padding: 0.75rem 1rem;
  border-left: 3px solid var(--alarm);
  background: var(--alarm-soft);
  max-width: 70ch;
}
.empty {
  max-width: 60ch;
}

/* Rooms on the left, the selected room's chart pinned on the right. */
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(360px, 1fr);
  gap: 1.5rem;
  align-items: start;
}

/* One panel, rooms separated by hairlines (the gap shows the background). */
.rooms {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(190px, 45%), 1fr));
  gap: 1px;
  background: var(--line);
  border: 1px solid var(--line);
  border-radius: 6px;
  overflow: hidden;
}

.detail {
  position: sticky;
  top: 1.5rem;
}

@media (max-width: 960px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .detail {
    position: static;
  }
  .top {
    flex-direction: column-reverse;
    gap: 0.5rem;
  }
}
</style>
