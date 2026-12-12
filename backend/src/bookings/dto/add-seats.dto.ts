import { IsDefined, Max, Min } from 'class-validator';
import { IsStrictInteger } from '../../common/validation/is-strict-integer.decorator';

/**
 * Add-seats input. `seats` must be a JSON integer in 1..100000; anything
 * else is rejected with 400. Extra fields are rejected by the whitelisting
 * ValidationPipe. Implicit conversion is OFF globally so numeric strings
 * stay raw and are rejected by IsStrictInteger.
 */
export class AddSeatsDto {
  @IsDefined()
  @IsStrictInteger()
  @Min(1)
  @Max(100000)
  seats: number;
}