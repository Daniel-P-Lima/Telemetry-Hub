import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { TelemetryPayloadV1Dto } from '@telemetry-hub/shared';
import { VirtualDevice } from './virtual-device.js';

const FIXED_TS = 1_765_000_000_000;

function aDevice() {
  return new VirtualDevice({
    id: 'sim-001',
    phase: 0,
    clock: () => FIXED_TS,
    random: () => 0.5,
  });
}

describe('VirtualDevice', () => {
  it('publishes to the topic the ingestor subscribes to', () => {
    expect(aDevice().topic).toBe('telemetry/sim-001/readings');
  });

  it('increments seq on every reading, starting at 0', () => {
    const device = aDevice();

    const seqs = [
      device.nextReading(),
      device.nextReading(),
      device.nextReading(),
    ].map((r) => r.seq);

    expect(seqs).toEqual([0, 1, 2]);
  });

  it('stamps readings with its id and the injected clock', () => {
    const reading = aDevice().nextReading();

    expect(reading).toMatchObject({
      version: 1,
      device_id: 'sim-001',
      ts: FIXED_TS,
    });
  });

  it('produces readings the ingestor accepts (shared DTO)', () => {
    const reading = aDevice().nextReading();

    // The same validation the ingestor runs (RF-03): the simulator and the
    // ingestor must agree on the payload contract.
    const errors = validateSync(
      plainToInstance(TelemetryPayloadV1Dto, reading),
    );

    expect(errors).toEqual([]);
  });

  it('keeps an independent seq per device', () => {
    const a = aDevice();
    const b = new VirtualDevice({ id: 'sim-002', phase: 0 });

    a.nextReading();
    a.nextReading();

    expect(b.nextReading().seq).toBe(0);
  });
});
