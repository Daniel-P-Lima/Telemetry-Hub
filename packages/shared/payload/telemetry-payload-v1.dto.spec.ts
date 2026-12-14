import "reflect-metadata";
import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { TelemetryPayloadV1Dto } from './telemetry-payload-v1.dto.js';

describe('TelemetryPayloadV1Dto', () => {
    const validPayload = {
        version : 1,
        device_id : "1122",
        ts : 2,
        seq: 3,
        temperature_c : 35.3,
        humidity_pct: 45,
        power_w : 44
    }

    describe('dto validation', () => {
        it('should validate the DTO with the correct information', () => {
            const plain = validPayload;

            const instance = plainToInstance(TelemetryPayloadV1Dto, plain);

            const errors = validateSync(instance)
            expect(errors).toHaveLength(0);
        })

        it('should invalidate the DTO with humidity higher than expected', () => {
            const plain = {...validPayload, humidity_pct : 150}

            
            const instance = plainToInstance(TelemetryPayloadV1Dto, plain);

            const errors = validateSync(instance)
            const failedFields = errors.map((error) => error.property);

            expect(failedFields).toEqual(['humidity_pct'])        
        })
    })
});
