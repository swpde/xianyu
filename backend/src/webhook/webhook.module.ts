import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module';
import { SmsProviderModule } from '../sms-provider/sms-provider.module';
import { WebhookController } from './webhook.controller';

@Module({
  imports: [OrdersModule, SmsProviderModule],
  controllers: [WebhookController]
})
export class WebhookModule {}
