import type { TelemetryPayloadV1 } from '@telemetry-hub/shared';
import { sampleColdRoom } from './cold-room.js';

export interface VirtualDeviceOptions {
  id: string;
  /** Phase of the cold room's cycle, in radians. */
  phase: number;
  /** Returns the current time in epoch milliseconds. Injected for tests. */
  clock?: () => number;
  /** Returns a number in [0, 1). Injected for tests. */
  random?: () => number;
}

/** One simulated sensor: it owns its sequence number and builds its readings. */
export class VirtualDevice {
  readonly id: string;
  /** While true, readings show the room warming up (demo anomaly). */
  doorOpen = false;

  private seq = 0;
  private readonly phase: number;
  private readonly clock: () => number;
  private readonly random: () => number;

  constructor({
    id,
    phase,
    clock = Date.now,
    random = Math.random,
  }: VirtualDeviceOptions) {
    this.id = id;
    this.phase = phase;
    this.clock = clock;
    this.random = random;
  }

  /** MQTT topic the ingestor subscribes to (telemetry/+/readings). */
  get topic(): string {
    return `telemetry/${this.id}/readings`;
  }

  /** Builds the next reading and advances the sequence number (FR-01, FR-04). */
  nextReading(): TelemetryPayloadV1 {
    const ts = this.clock();
    const sample = sampleColdRoom({
      now: ts,
      phase: this.phase,
      random: this.random,
      doorOpen: this.doorOpen,
    });

    return {
      version: 1,
      device_id: this.id,
      ts,
      seq: this.seq++,
      ...sample,
    };
  }
}
