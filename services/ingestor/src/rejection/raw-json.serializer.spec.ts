import { MqttRecordBuilder } from '@nestjs/microservices';
import { RawJsonSerializer } from './raw-json.serializer.js';

describe('RawJsonSerializer', () => {
  const serializer = new RawJsonSerializer();
  const data = { reason: 'validation_failed', payload: 'hello' };

  it('sends only the data, without the { pattern, data } envelope', () => {
    const output = serializer.serialize({
      pattern: 'telemetry/rejected',
      data,
    });

    expect(JSON.parse(output)).toEqual(data);
  });

  it('unwraps an MqttRecord and drops its publish options', () => {
    const record = new MqttRecordBuilder(data).setQoS(1).build();

    const output = serializer.serialize({
      pattern: 'telemetry/rejected',
      data: record,
    });

    expect(JSON.parse(output)).toEqual(data);
  });
});
