import {
  IsEmail,
  IsString,
  MinLength,
} from 'class-validator';

/**
 * Registration input. Note: no "role" field — new users are always USER and
 * register never accepts a role. Extra properties (e.g. role) are rejected by
 * the global ValidationPipe (whitelist + forbidNonWhitelisted) with 400.
 */
export class RegisterDto {
  @IsString()
  name: string;

  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  password: string;
}