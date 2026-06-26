import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LogsModule } from '../logs/logs.module';
import { OrdersModule } from '../orders/orders.module';
import { SmsProviderModule } from '../sms-provider/sms-provider.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [AuthModule, LogsModule, OrdersModule, SmsProviderModule],
  providers: [AdminService],
  controllers: [AdminController]
})
export class AdminModule {}
