import { Type } from 'class-transformer';
import { IsInt, IsNumber, IsOptional, IsString, Length, Min } from 'class-validator';

export class ProviderTestRequestPhoneDto {
  @IsString()
  @Length(1, 64)
  serviceName!: string;

  @IsInt()
  @Min(0)
  country!: number;

  @IsOptional()
  @IsString()
  operator?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  maxPrice?: number;
}

export class ProviderTestPricesQueryDto {
  @IsString()
  @Length(1, 64)
  serviceName!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  country?: number;
}
