import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LogsModule } from '../logs/logs.module';
import { SmsProviderModule } from '../sms-provider/sms-provider.module';
import { OrdersService } from './orders.service';

@Module({
  imports: [AuthModule, LogsModule, SmsProviderModule],
  providers: [OrdersService],
  exports: [OrdersService]
})
export class OrdersModule {}
