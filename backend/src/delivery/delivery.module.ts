import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LogsModule } from '../logs/logs.module';
import { DeliveryApiKeyGuard } from './delivery-api-key.guard';
import { DeliveryController } from './delivery.controller';
import { DeliveryService } from './delivery.service';

@Module({
  imports: [AuthModule, LogsModule],
  controllers: [DeliveryController],
  providers: [DeliveryService, DeliveryApiKeyGuard]
})
export class DeliveryModule {}
