import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

/** Login only checks shape, so accounts made before these rules still work. */
export class CredentialsDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  username!: string;

  // bcrypt ignores everything past 72 bytes
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password!: string;
}

// The frontend repeats these rules in src/validation.js.
export class SignupDto {
  @Matches(/^[A-Za-z0-9_.-]{3,32}$/, {
    message: 'Username must be 3-32 letters, numbers, dots, dashes or underscores',
  })
  username!: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(72, { message: 'Password must be at most 72 characters' })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d)/, { message: 'Password must include a letter and a number' })
  password!: string;
}
