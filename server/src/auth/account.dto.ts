import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class SetEmailDto {
  @IsEmail({}, { message: 'Enter a valid email address' })
  @MaxLength(254)
  @ApiProperty()
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(72)
  @ApiPropertyOptional()
  password?: string;
}

export class ForgotPasswordDto {
  @IsEmail({}, { message: 'Enter a valid email address' })
  @MaxLength(254)
  @ApiProperty()
  email!: string;
}

export class TokenDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  @ApiProperty()
  token!: string;
}

export class ResetPasswordDto extends TokenDto {
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(72, { message: 'Password must be at most 72 characters' })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d)/, { message: 'Password must include a letter and a number' })
  @ApiProperty()
  password!: string;
}

export class GoogleDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4096)
  @ApiProperty()
  credential!: string;
}
