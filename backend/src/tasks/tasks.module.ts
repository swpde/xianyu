import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module';
import { TasksService } from './tasks.service';

@Module({
  imports: [OrdersModule],
  providers: [TasksService]
})
export class TasksModule {}
