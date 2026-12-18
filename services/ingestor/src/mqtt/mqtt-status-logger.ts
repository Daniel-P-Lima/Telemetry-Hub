import type { Observable, Subscription } from 'rxjs';

export interface StatusLogger {
  log(message: string): void;
  warn(message: string): void;
}

export function logMqttStatus(
  status$: Observable<string>,
  logger: StatusLogger,
  brokerUrl: string | undefined,
): Subscription {
  let reconnects = 0;
  return status$.subscribe((s) => {
    if (s === 'connected' && reconnects === 0) {
      logger.log(`MQTT connected on ${brokerUrl}`);
    } else if (s === 'reconnecting' && reconnects === 0) {
      reconnects++;
      logger.warn(`MQTT connection lost, trying to reconnect to ${brokerUrl}`);
    } else if (s === 'reconnecting' && reconnects > 0) {
      reconnects++;
    } else if (s === 'connected' && reconnects > 0) {
      logger.log(
        `MQTT reconnected after ${reconnects} attempts to ${brokerUrl}`,
      );
      reconnects = 0;
    }
  });
}
