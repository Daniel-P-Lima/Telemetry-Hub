import {
  MqttRecord,
  type OutgoingEvent,
  type Serializer,
} from '@nestjs/microservices';

/**
 * Serializes only the event's data.
 *
 * Nest's default MQTT serializer wraps every message as
 * `{ "pattern": "...", "data": ... }`. That envelope only makes sense when the
 * consumer is another Nest service; `telemetry/rejected` is read by operators
 * and generic tools, so we publish the data as plain JSON instead.
 */
export class RawJsonSerializer implements Serializer<OutgoingEvent, string> {
  serialize(packet: OutgoingEvent): string {
    // An MqttRecord carries publish options (QoS, retain) next to the data;
    // the options are applied by the client, only the data goes on the wire.
    const data: unknown =
      packet.data instanceof MqttRecord ? packet.data.data : packet.data;
    return JSON.stringify(data);
  }
}
