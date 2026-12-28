import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Equals, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const USERNAME_PATTERN = /^[A-Za-z0-9_.-]{3,32}$/;
const USERNAME_MSG = 'Username must be 3-32 letters, numbers, dots, dashes or underscores';
const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d)/;
const PASSWORD_MSG = 'Password must include a letter and a number';

/** Login only checks shape, so accounts made before these rules still work. */
export class CredentialsDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  @ApiProperty()
  username!: string;

  // bcrypt ignores everything past 72 bytes
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  @ApiProperty()
  password!: string;
}

// The frontend repeats these rules in src/validation.js.
export class SignupDto {
  @Matches(USERNAME_PATTERN, { message: USERNAME_MSG })
  @ApiProperty()
  username!: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(72, { message: 'Password must be at most 72 characters' })
  @Matches(PASSWORD_PATTERN, { message: PASSWORD_MSG })
  @ApiProperty()
  password!: string;
}

export class ChangeUsernameDto {
  @Matches(USERNAME_PATTERN, { message: USERNAME_MSG })
  @ApiProperty()
  username!: string;
}

export class ChangePasswordDto {
  // not needed by an account made through Google that has no password yet
  @IsOptional()
  @IsString()
  @MaxLength(72)
  @ApiPropertyOptional()
  current_password?: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(72, { message: 'Password must be at most 72 characters' })
  @Matches(PASSWORD_PATTERN, { message: PASSWORD_MSG })
  @ApiProperty()
  new_password!: string;

  @IsString()
  @ApiProperty()
  confirm_password!: string;
}

export class DeleteAccountDto {
  @IsOptional()
  @IsString()
  @MaxLength(72)
  @ApiPropertyOptional()
  password?: string;

  @IsString()
  @Equals('DELETE', { message: "Confirmation must equal 'DELETE'" })
  @ApiProperty()
  confirmation!: string;
}
