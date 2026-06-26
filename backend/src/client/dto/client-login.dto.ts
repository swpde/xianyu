import { IsString, Length } from 'class-validator';

export class ClientLoginDto {
  @IsString()
  @Length(2, 128)
  linkId!: string;

  @IsString()
  @Length(4, 64)
  code!: string;
}
