import { Controller, Sse, type MessageEvent } from '@nestjs/common';
import { interval, map, merge, type Observable } from 'rxjs';
import { ReadingsListener } from './readings-listener.js';

/**
 * Sent when no reading arrives for a while. Proxies (Caddy, AWS load
 * balancers) close idle connections, usually after 30-60 s.
 */
export const HEARTBEAT_MS = 15_000;

@Controller('readings')
export class LiveController {
  constructor(private readonly listener: ReadingsListener) {}

  /**
   * Server-Sent Events: `event: reading` with a LiveReading as JSON for every
   * stored reading, and `event: ping` as a keep-alive. Each browser that
   * opens the stream subscribes to the same shared listener.
   */
  @Sse('stream')
  stream(): Observable<MessageEvent> {
    return merge(
      this.listener.readings$.pipe(
        map((reading): MessageEvent => ({ type: 'reading', data: reading })),
      ),
      interval(HEARTBEAT_MS).pipe(
        map((): MessageEvent => ({ type: 'ping', data: '' })),
      ),
    );
  }
}
