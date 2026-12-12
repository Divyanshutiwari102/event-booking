import { Transform } from 'class-transformer';
import { IsISO8601, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';

/**
 * Update event input. All fields optional. `seatsAvailable` is deliberately
 * absent: seats change only through booking, cancelling and add-seats, so
 * sending it is rejected with 400 (forbidNonWhitelisted).
 */
export class UpdateEventDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  eventCode?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  venue?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  category?: string;

  @IsOptional()
  @IsISO8601()
  dateTime?: string;

  @Transform(({ value }) => Number(value))
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price?: number;
}