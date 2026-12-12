import { IsDefined } from 'class-validator';

/**
 * Book event input. Minimal in this step: only `tickets` is required. Strict
 * integer validation (reject "2", 1.5, null, 0, -1) is added in the next
 * step so that each rule has its own failing test first.
 */
export class BookEventDto {
  @IsDefined()
  tickets: number;
}