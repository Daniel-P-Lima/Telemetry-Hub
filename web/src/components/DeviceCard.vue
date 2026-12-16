<script setup lang="ts">
import { computed } from 'vue';
import {
  formatAgo,
  HOT_THRESHOLD_C,
  isHot,
  SCALE_MAX_C,
  SCALE_MIN_C,
  scalePosition,
  type DeviceState,
} from '../fleet';

const props = defineProps<{
  device: DeviceState;
  now: number;
  selected: boolean;
}>();

const emit = defineEmits<{ select: [id: string] }>();

const hot = computed(() => isHot(props.device));
const reading = computed(() => props.device.lastReading);
const ago = computed(() => formatAgo(props.device.lastSeenAt, props.now));

// Positions on the 0–12 °C scale, as CSS percentages.
const limitAt = `${scalePosition(HOT_THRESHOLD_C) * 100}%`;
const markerAt = computed(() =>
  reading.value ? `${scalePosition(reading.value.temperatureC) * 100}%` : '0%',
);

const seen = computed(() =>
  props.device.online ? `Updated ${ago.value}` : `Last reading ${ago.value}`,
);
</script>

<template>
  <button
    type="button"
    class="room"
    :class="{ hot, offline: !device.online, selected }"
    :aria-pressed="selected"
    data-test="device-card"
    @click="emit('select', device.id)"
  >
    <span class="head">
      <span class="name">{{ device.name }}</span>
      <span
        class="signal"
        :class="device.online ? 'on' : 'off'"
        data-test="status"
        >{{ device.online ? 'Online' : 'Offline' }}</span
      >
    </span>

    <template v-if="reading">
      <span class="reading" data-test="temperature"
        >{{ reading.temperatureC.toFixed(1) }}<span class="unit">°C</span></span
      >

      <span
        class="scale"
        role="img"
        :aria-label="`${reading.temperatureC.toFixed(1)} °C on a ${SCALE_MIN_C} to ${SCALE_MAX_C} °C scale, limit ${HOT_THRESHOLD_C} °C`"
        :style="{ '--limit': limitAt, '--marker': markerAt }"
      >
        <span class="marker" />
      </span>

      <span v-if="hot" class="alarm" data-test="alert"
        >Above {{ HOT_THRESHOLD_C }} °C</span
      >
      <span class="meta">
        {{ reading.humidityPct.toFixed(0) }}% humidity,
        {{ reading.powerW.toFixed(0) }} W
      </span>
      <span class="seen">{{ seen }}</span>
    </template>
    <span v-else class="seen empty">No readings yet</span>
  </button>
</template>

<style scoped>
.room {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  min-height: 11.5rem;
  padding: 1rem 1.1rem 0.9rem;
  border: 0;
  background: var(--panel);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.room:hover {
  background: #ffffff;
}
.room.selected {
  box-shadow: inset 0 0 0 2px var(--ink);
}
.room:focus-visible {
  outline: 2px solid var(--glacier);
  outline-offset: -4px;
}

.head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.5rem;
}
.name {
  font-weight: 600;
}
.signal {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: var(--step--1);
  color: var(--steel);
}
.signal::before {
  content: '';
  width: 0.45rem;
  height: 0.45rem;
  border-radius: 50%;
  background: currentColor;
}
.signal.on {
  color: var(--signal);
}

/* The reading, condensed and heavy like a cold-room controller's display. */
.reading {
  font-size: var(--step-3);
  font-weight: 760;
  font-stretch: 68%;
  line-height: 1;
  letter-spacing: -0.01em;
}
.unit {
  margin-left: 0.1em;
  font-size: var(--step-0);
  font-weight: 500;
  font-stretch: 100%;
  color: var(--steel);
}

/* 0–12 °C: blue up to the limit, red beyond it, a bar at the reading. */
.scale {
  position: relative;
  height: 0.4rem;
  border-radius: 2px;
  background: linear-gradient(
    to right,
    var(--glacier-soft) var(--limit),
    var(--alarm-soft) var(--limit)
  );
}
.scale::after {
  /* the 8 °C limit */
  content: '';
  position: absolute;
  left: var(--limit);
  top: -0.2rem;
  bottom: -0.2rem;
  width: 1px;
  background: var(--alarm);
}
.marker {
  position: absolute;
  left: var(--marker);
  top: -0.3rem;
  bottom: -0.3rem;
  width: 3px;
  margin-left: -1.5px;
  border-radius: 1px;
  background: var(--ink);
  transition: left 0.6s ease-out;
}

.meta,
.seen {
  font-size: var(--step--1);
  color: var(--steel);
}
.seen {
  margin-top: auto;
}
.empty {
  margin-top: 1.5rem;
}

/* Above the limit: the only loud thing on the page. */
.room.hot {
  background: var(--alarm-soft);
}
.room.hot .reading {
  color: var(--alarm);
}
.room.hot .marker {
  background: var(--alarm);
}
.room.hot::before {
  /* a bar along the top edge, so warm rooms stand out across the panel */
  content: '';
  position: absolute;
  inset: 0 0 auto;
  height: 4px;
  background: var(--alarm);
}
.room.hot .scale {
  /* the tile is already pink: a stronger red keeps the scale readable */
  background: linear-gradient(
    to right,
    var(--glacier-soft) var(--limit),
    rgb(200 50 43 / 0.3) var(--limit)
  );
}
.alarm {
  font-size: var(--step--1);
  font-weight: 650;
  color: var(--alarm);
}

/* Phones: two rooms per row, so the chart is not 20 tiles away. */
@media (max-width: 560px) {
  .room {
    min-height: 0;
    gap: 0.45rem;
    padding: 0.8rem 0.75rem;
  }
  .head {
    flex-direction: column;
    gap: 0.1rem;
  }
  .reading {
    font-size: var(--step-2);
  }
}

.room.offline .reading {
  color: var(--steel);
}
.room.offline .marker {
  background: var(--steel);
}
</style>
