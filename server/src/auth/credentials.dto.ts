import { IsString, MaxLength, MinLength } from 'class-validator';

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
