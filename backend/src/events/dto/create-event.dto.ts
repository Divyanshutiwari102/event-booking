import { Transform } from 'class-transformer';
import { IsISO8601, IsNotEmpty, IsNumber, IsString, Min } from 'class-validator';
import { IsStrictInteger } from '../../common/validation/is-strict-integer.decorator';
import { IsStrictNumber } from '../../common/validation/is-strict-number.decorator';

/**
 * Create event input. `price` is rupees (number, max 2 decimals, >= 0) and is
 * stored as integer paise by the service. `eventCode` is trimmed before
 * validation so a whitespace-only code is rejected.
 */
export class CreateEventDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  eventCode: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  venue: string;

  @IsString()
  @IsNotEmpty()
  category: string;

  @IsISO8601()
  dateTime: string;

  @Transform(({ value }) => {
    // Leave null, "" and non-numeric values untouched so IsStrictNumber
    // rejects them with 400 instead of silently coercing them to 0.
    if (value === null || value === '' || value === undefined) return value;
    const n = Number(value);
    return Number.isFinite(n) ? n : value;
  })
  @IsStrictNumber()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price: number;

  @Transform(({ value }) => {
    // Leave null, "" and non-numeric values untouched so IsStrictInteger
    // rejects them with 400 instead of silently coercing them to 0.
    if (value === null || value === '' || value === undefined) return value;
    const n = Number(value);
    return Number.isFinite(n) ? n : value;
  })
  @IsStrictInteger()
  @Min(0)
  seatsAvailable: number;
}