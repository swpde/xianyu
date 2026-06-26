import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class DeliveryCardDto {
  @IsOptional()
  @IsString()
  @MaxLength(128)
  orderNo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  externalOrderNo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  tradeNo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  serviceName?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity?: number;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  buyerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  buyerRemark?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxPhoneCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxSmsCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxUsageCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expiredHours?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  accessLinkSlug?: string;
}
