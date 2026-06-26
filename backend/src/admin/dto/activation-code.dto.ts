import { IsArray, IsDateString, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class CreateActivationCodeDto {
  @IsString()
  accessLinkSlug!: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsInt()
  @Min(1)
  maxUsageCount!: number;

  @IsDateString()
  expiredAt!: string;

  @IsArray()
  allowedServices!: string[];

  @IsInt()
  @Min(1)
  maxPhoneCount!: number;

  @IsInt()
  @Min(1)
  maxSmsCount!: number;
}

export class BatchActivationCodeDto extends CreateActivationCodeDto {
  @IsInt()
  @Min(1)
  count!: number;
}
