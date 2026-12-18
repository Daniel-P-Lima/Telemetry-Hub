import { Subject } from 'rxjs';
import type { Mock } from 'vitest';
import { logMqttStatus } from './mqtt-status-logger.js';

const BROKER_URL = 'mqtt://broker:1883';

type LogFn = (message: string) => void;

describe('logMqttStatus', () => {
  // Stands in for the microservice's status observable: each test pushes
  // the statuses itself, so no broker and no Nest application are needed.
  let status$: Subject<string>;
  // Fake logger: records every call, so a test can ask what was logged.
  let logger: { log: Mock<LogFn>; warn: Mock<LogFn> };

  beforeEach(() => {
    status$ = new Subject<string>();
    logger = { log: vi.fn<LogFn>(), warn: vi.fn<LogFn>() };
    logMqttStatus(status$, logger, BROKER_URL);
  });

  it('logs the first connection with the broker URL', () => {
    status$.next('connected');

    expect(logger.log).toHaveBeenCalledTimes(1);
    expect(logger.log).toHaveBeenCalledWith(`MQTT connected on ${BROKER_URL}`);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('warns once when the connection is lost, however many attempts follow', () => {
    status$.next('connected');
    status$.next('reconnecting');
    status$.next('reconnecting');
    status$.next('reconnecting');

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('connection lost'),
    );
  });

  it('logs the reconnection with the number of attempts', () => {
    status$.next('connected');
    status$.next('reconnecting');
    status$.next('reconnecting');
    status$.next('reconnecting');
    status$.next('connected');

    expect(logger.log).toHaveBeenLastCalledWith(
      `MQTT reconnected after 3 attempts to ${BROKER_URL}`,
    );
  });

  it('counts the attempts of each outage separately', () => {
    status$.next('connected');
    status$.next('reconnecting');
    status$.next('reconnecting');
    status$.next('connected');
    status$.next('reconnecting');
    status$.next('connected');

    expect(logger.warn).toHaveBeenCalledTimes(2);
    expect(logger.log).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('after 2 attempts'),
    );
    expect(logger.log).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('after 1 attempts'),
    );
  });

  it('ignores the statuses it does not report', () => {
    status$.next('disconnected');
    status$.next('closed');

    expect(logger.log).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
  });
});
