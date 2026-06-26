import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { OrdersModule } from '../orders/orders.module';
import { ClientController } from './client.controller';

@Module({
  imports: [AuthModule, OrdersModule],
  controllers: [ClientController]
})
export class ClientModule {}
