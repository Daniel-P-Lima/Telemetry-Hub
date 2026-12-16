<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onMounted,
  onUnmounted,
  ref,
  useTemplateRef,
  watch,
} from 'vue';
import RoomDetail from './components/RoomDetail.vue';
import RoomTile from './components/RoomTile.vue';
import {
  countByStatus,
  fleetHeadline,
  HOT_THRESHOLD_C,
  roomStatus,
  tileColor,
} from './fleet';
import { STATUS, STATUS_ORDER } from './status';
import { useFleet } from './useFleet';

// ECharts is most of the bundle. Loading the chart on demand puts it in its
// own file, so the map shows up before the chart library has downloaded.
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
    const warm = list.find((d) => roomStatus(d) === 'warm');
    selectedId.value = (warm ?? list[0]!).id;
  }
});

// On narrow screens the detail sits below the map: bring it into view, so
// selecting a room visibly does something.
const side = useTemplateRef<HTMLElement>('side');
async function select(id: string): Promise<void> {
  selectedId.value = id;
  if (!window.matchMedia('(max-width: 960px)').matches) return;
  await nextTick();
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  side.value?.scrollIntoView({
    behavior: reduce ? 'auto' : 'smooth',
    block: 'start',
  });
}

const storeName = computed(() => devices.value[0]?.store.name ?? '');
const headline = computed(() => fleetHeadline(devices.value));
const counts = computed(() => countByStatus(devices.value));
const anyWarm = computed(() => counts.value.warm > 0);

// The summary always lists the three states an operator acts on, even at
// zero ("0 too warm" is good news); "waiting" only when there is one.
const summary = computed(() =>
  STATUS_ORDER.filter((s) => s !== 'waiting' || counts.value.waiting > 0).map(
    (s) => ({ status: s, count: counts.value[s], ...STATUS[s] }),
  ),
);

// The legend's colour bar uses the same colours as the tiles.
const rampStyle = {
  background: `linear-gradient(to right, ${tileColor(0)}, ${tileColor(HOT_THRESHOLD_C)} 66.6%, var(--alarm) 66.6%)`,
};

const streamLabel = computed(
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
      <div>
        <p class="store">{{ storeName || 'Cold rooms' }}</p>
        <h1 v-if="loaded" :class="{ alarm: anyWarm }" data-test="headline">
          {{ headline }}
        </h1>
        <h1 v-else>Cold rooms</h1>
      </div>
      <p
        class="stream"
        :class="status"
        data-test="stream-status"
        aria-live="polite"
        :title="
          status === 'live'
            ? 'Readings arrive as soon as the sensors send them'
            : 'The connection to the server dropped. It is coming back by itself'
        "
      >
        {{ streamLabel }}
      </p>
    </header>

    <p v-if="error" class="error" role="alert">
      The dashboard cannot reach the server ({{ error }}). It keeps trying;
      check that the API is running.
    </p>

    <p v-if="loaded && devices.length === 0" class="empty">
      No cold rooms yet. Register the demo rooms with
      <code>npm run db:seed -w @telemetry-hub/db</code>, then start the
      simulator.
    </p>

    <ul v-if="devices.length > 0" class="summary" aria-label="Rooms by status">
      <li
        v-for="item in summary"
        :key="item.status"
        :class="[item.status, { zero: item.count === 0 }]"
        :title="item.meaning"
        :data-test="`count-${item.status}`"
      >
        <component
          :is="item.icon"
          :size="18"
          :stroke-width="2.25"
          aria-hidden="true"
        />
        <strong>{{ item.count }}</strong> {{ item.label.toLowerCase() }}
      </li>
    </ul>

    <main v-if="devices.length > 0" class="layout">
      <section aria-labelledby="map-title">
        <h2 id="map-title" class="hint">
          Each square is one cold room. Select one to see its last hour.
        </h2>
        <div class="map" role="group" aria-labelledby="map-title">
          <RoomTile
            v-for="device in devices"
            :key="device.id"
            :device="device"
            :selected="device.id === selectedId"
            @select="select"
          />
        </div>
        <div class="legend" aria-hidden="true">
          <span>Colder</span>
          <span class="ramp" :style="rampStyle">
            <span class="limit">{{ HOT_THRESHOLD_C }} °C limit</span>
          </span>
          <span>Too warm</span>
        </div>
      </section>

      <aside v-if="selected" ref="side" class="side">
        <RoomDetail :device="selected" :now="now">
          <TemperatureChart
            :device-id="selected.id"
            :device-name="selected.name"
            :fleet="fleet"
          />
        </RoomDetail>
      </aside>
    </main>
  </div>
</template>

<style scoped>
.page {
  max-width: 1280px;
  margin: 0 auto;
  padding: 2.25rem clamp(1rem, 3vw, 2.5rem) 3rem;
}

.top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1.5rem;
}
.store {
  margin: 0;
  color: var(--steel);
}
h1 {
  margin: 0.15rem 0 0;
  max-width: 48ch;
  font-size: var(--step-2);
  font-weight: 700;
  font-stretch: 85%;
  line-height: 1.15;
  text-wrap: balance;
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
  cursor: help;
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
  margin: 1.25rem 0 0;
  padding: 0.75rem 1rem;
  border-left: 3px solid var(--alarm);
  background: var(--alarm-soft);
  max-width: 70ch;
}
.empty {
  max-width: 60ch;
}

/* Counts per status. Same icons and colours as the tiles: also the legend. */
.summary {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.5rem;
  margin: 1.25rem 0 2rem;
  padding: 0;
  list-style: none;
}
.summary li {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  cursor: help;
}
.summary strong {
  font-size: var(--step-1);
  font-weight: 760;
  font-stretch: 75%;
}
.summary .ok {
  color: var(--glacier);
}
.summary .warm {
  color: var(--alarm);
}
.summary .offline,
.summary .waiting {
  color: var(--steel);
}
.summary .zero {
  opacity: 0.55;
}

.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(360px, 0.95fr);
  gap: 2.5rem;
  align-items: start;
}
.hint {
  margin: 0 0 0.75rem;
  font-size: var(--step--1);
  font-weight: 400;
  color: var(--steel);
}

.map {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
  gap: 8px;
}

.legend {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-top: 1rem;
  padding-bottom: 1.25rem;
  font-size: var(--step--1);
  color: var(--steel);
}
.ramp {
  position: relative;
  flex: 1;
  height: 8px;
  border-radius: 4px;
}
.limit {
  position: absolute;
  left: 66.6%;
  top: 12px;
  transform: translateX(-50%);
  color: var(--alarm);
  white-space: nowrap;
}

.side {
  position: sticky;
  top: 1.5rem;
}

@media (max-width: 960px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .side {
    position: static;
    scroll-margin-top: 1rem;
  }
  .map {
    grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  }
  .top {
    flex-direction: column-reverse;
    gap: 0.5rem;
  }
}
</style>
