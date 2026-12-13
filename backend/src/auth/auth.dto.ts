import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CredentialsDto {
  @IsString()
  @MinLength(3)
  @MaxLength(32)
  @Matches(/^[a-zA-Z0-9_.-]+$/, {
    message: 'username can only contain letters, numbers, dots, dashes and underscores',
  })
  username: string;

  @IsString()
  @MinLength(6)
  @MaxLength(128)
  password: string;
}
