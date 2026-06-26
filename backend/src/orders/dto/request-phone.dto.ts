import { IsInt, IsNumber, IsOptional, IsString, Length, Min } from 'class-validator';

export class RequestPhoneDto {
  @IsString()
  @Length(2, 64)
  serviceName!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  country?: number;

  @IsOptional()
  @IsString()
  operator?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  maxPrice?: number;
}
