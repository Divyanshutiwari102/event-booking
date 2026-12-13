import { IsDefined, Max, Min } from 'class-validator';
import { IsStrictInteger } from '../../common/validation/is-strict-integer.decorator';

/**
 * Book event input. `tickets` must be a JSON integer in 1..1000: 0, -1,
 * 1.5, "2", null and missing values are rejected with 400. Extra fields are
 * rejected by the whitelisting ValidationPipe (forbidNonWhitelisted).
 * Note: the global ValidationPipe has implicit conversion OFF so numeric
 * strings stay raw and are rejected by IsStrictInteger instead of being
 * coerced to numbers.
 */
export class BookEventDto {
  @IsDefined()
  @IsStrictInteger()
  @Min(1)
  @Max(1000)
  tickets: number;
}