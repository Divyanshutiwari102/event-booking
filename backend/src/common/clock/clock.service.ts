import { Injectable } from '@nestjs/common';

/**
 * Injectable clock so tests can control "now" (past events, cancelling after
 * the event starts, token expiry, etc.). Production uses the real clock.
 */
@Injectable()
export class ClockService {
  now(): Date {
    return new Date();
  }
}
