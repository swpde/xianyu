import { Module } from '@nestjs/common';
import { LogsModule } from '../logs/logs.module';
import { AuthService } from './auth.service';
import { RateLimitService } from './rate-limit.service';

@Module({
  imports: [LogsModule],
  providers: [AuthService, RateLimitService],
  exports: [AuthService, RateLimitService]
})
export class AuthModule {}
