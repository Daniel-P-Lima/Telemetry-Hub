<script setup lang="ts">
import { computed } from 'vue';
import { roomStatus, tileColor, type DeviceState } from '../fleet';
import { STATUS } from '../status';

const props = defineProps<{
  device: DeviceState;
  selected: boolean;
}>();

const emit = defineEmits<{ select: [id: string] }>();

const status = computed(() => roomStatus(props.device));
const meta = computed(() => STATUS[status.value]);
const temperature = computed(() =>
  props.device.lastReading
    ? `${props.device.lastReading.temperatureC.toFixed(1)}°`
    : null,
);

// Only rooms that report a current temperature get the blue scale. Warm,
// silent and waiting rooms have their own look (see the styles).
const background = computed(() =>
  status.value === 'ok' && props.device.lastReading
    ? tileColor(props.device.lastReading.temperatureC)
    : undefined,
);

const label = computed(() => {
  const value =
    status.value === 'ok' || status.value === 'warm'
      ? `, ${temperature.value}C`
      : '';
  return `${props.device.name}: ${meta.value.label}${value}`;
});
</script>

<template>
  <button
    type="button"
    class="tile"
    :class="status"
    :style="{ background }"
    :aria-pressed="selected"
    :aria-label="label"
    data-test="room-tile"
    @click="emit('select', device.id)"
  >
    <span class="top">
      <component
        :is="meta.icon"
        class="icon"
        :size="16"
        :stroke-width="2.25"
        aria-hidden="true"
      />
      <span class="name">{{ device.name }}</span>
    </span>
    <span
      v-if="status === 'ok' || status === 'warm'"
      class="value"
      data-test="temperature"
      >{{ temperature }}</span
    >
    <span v-else class="value quiet" data-test="temperature">{{
      meta.label
    }}</span>
  </button>
</template>

<style scoped>
.tile {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.5rem;
  min-height: 6.5rem;
  padding: 0.7rem 0.75rem 0.75rem;
  border: 0;
  border-radius: 8px;
  background: var(--panel);
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.tile:hover {
  filter: brightness(0.97);
}
.tile[aria-pressed='true'] {
  outline: 3px solid var(--ink);
  outline-offset: 2px;
}
.tile:focus-visible {
  outline: 3px solid var(--glacier);
  outline-offset: 2px;
}

.top {
  display: flex;
  align-items: flex-start;
  gap: 0.35rem;
  min-width: 0;
}
.icon {
  flex: none;
  margin-top: 0.05rem;
  color: var(--glacier);
}
/* Up to two lines: every name starts with "Cold room", so cutting the end
   would hide the part that tells rooms apart. */
.name {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  font-size: var(--step--1);
  font-weight: 600;
  line-height: 1.2;
}

.value {
  font-size: var(--step-2);
  font-weight: 760;
  font-stretch: 68%;
  line-height: 1;
}
.value.quiet {
  font-size: var(--step--1);
  font-weight: 600;
  font-stretch: 100%;
}

/* Above the limit: the one loud colour on the page. */
.tile.warm {
  background: var(--alarm);
  color: #ffffff;
}
.tile.warm .icon {
  color: #ffffff;
}

/* No signal: striped, like tape on equipment that is out of service. */
.tile.offline {
  background: repeating-linear-gradient(
    135deg,
    #dfe7eb 0 7px,
    #eef3f5 7px 14px
  );
  color: var(--steel);
}
@media (max-width: 560px) {
  .tile {
    min-height: 5.5rem;
    padding: 0.6rem;
  }
}

.tile.offline .icon,
.tile.waiting .icon {
  color: var(--steel);
}
.tile.waiting {
  background: var(--panel);
  color: var(--steel);
  box-shadow: inset 0 0 0 1px var(--line);
}
</style>
