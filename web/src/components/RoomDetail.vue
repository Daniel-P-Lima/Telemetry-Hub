<script setup lang="ts">
import { computed } from 'vue';
import { Clock, Droplets, Zap } from 'lucide-vue-next';
import { formatAgo, roomStatus, type DeviceState } from '../fleet';
import { STATUS } from '../status';

const props = defineProps<{
  device: DeviceState;
  now: number;
}>();

const status = computed(() => roomStatus(props.device));
const meta = computed(() => STATUS[status.value]);
const reading = computed(() => props.device.lastReading);
const ago = computed(() => formatAgo(props.device.lastSeenAt, props.now));
</script>

<template>
  <section class="detail" data-test="room-detail">
    <h2>{{ device.name }}</h2>

    <p class="status" :class="status" data-test="status">
      <component
        :is="meta.icon"
        class="status-icon"
        :size="18"
        :stroke-width="2.25"
        aria-hidden="true"
      />
      <span
        ><strong>{{ meta.label }}.</strong> {{ meta.meaning }}.</span
      >
    </p>

    <p v-if="reading" class="big" :class="status" data-test="temperature">
      {{ reading.temperatureC.toFixed(1) }}<span class="unit">°C</span>
    </p>

    <slot />

    <dl v-if="reading" class="facts">
      <div>
        <dt><Droplets :size="16" aria-hidden="true" />Humidity</dt>
        <dd>{{ reading.humidityPct.toFixed(0) }}%</dd>
      </div>
      <div>
        <dt><Zap :size="16" aria-hidden="true" />Power</dt>
        <dd>{{ reading.powerW.toFixed(0) }} W</dd>
      </div>
      <div>
        <dt><Clock :size="16" aria-hidden="true" />Last reading</dt>
        <dd data-test="ago">{{ ago }}</dd>
      </div>
    </dl>
  </section>
</template>

<style scoped>
.detail {
  padding: 1.5rem 1.75rem 1.25rem;
  border-radius: 12px;
  background: var(--panel);
}
h2 {
  margin: 0;
  font-size: var(--step-1);
  font-weight: 700;
  font-stretch: 85%;
}

.status {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  margin: 0.6rem 0 0;
  max-width: 52ch;
  color: var(--steel);
}
.status-icon {
  flex: none;
  margin-top: 0.15rem;
  color: var(--glacier);
}
.status strong {
  color: var(--ink);
}
.status.warm,
.status.warm strong,
.status.warm .status-icon {
  color: var(--alarm);
}
.status.offline .status-icon,
.status.waiting .status-icon {
  color: var(--steel);
}

.big {
  margin: 0.75rem 0 0.5rem;
  font-size: 3.5rem;
  font-weight: 760;
  font-stretch: 65%;
  line-height: 1;
}
.big.warm {
  color: var(--alarm);
}
.big.offline {
  color: var(--steel);
}
.unit {
  margin-left: 0.1em;
  font-size: var(--step-1);
  font-weight: 500;
  font-stretch: 100%;
  color: var(--steel);
}

.facts {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem 2.5rem;
  margin: 1rem 0 0;
  padding-top: 1rem;
  border-top: 1px solid var(--line);
}
dt {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  font-size: var(--step--1);
  color: var(--steel);
}
dd {
  margin: 0.15rem 0 0;
  font-weight: 650;
}
</style>
