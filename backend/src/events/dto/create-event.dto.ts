import { Transform } from 'class-transformer';
import { IsInt, IsISO8601, IsNotEmpty, IsNumber, IsString, Min } from 'class-validator';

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

  @Transform(({ value }) => Number(value))
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price: number;

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(0)
  seatsAvailable: number;
}