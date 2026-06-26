import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from '../orders/orders.service';

@Injectable()
export class TasksService {
  private readonly logger = new Logger(TasksService.name);

  constructor(private readonly orders: OrdersService, private readonly prisma: PrismaService) {}

  @Cron('*/10 * * * * *')
  async pollSms() {
    try {
      const count = await this.orders.pollWaitingOrders(50);
      if (count) this.logger.debug(`Polled ${count} waiting orders`);
    } catch (error: any) {
      this.logger.error(`SMS polling failed: ${error.message}`);
    }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async expireOrders() {
    await this.orders.expireOrders();
  }

  @Cron('*/10 * * * *')
  async expireActivationCodes() {
    await this.prisma.activationCode.updateMany({
      where: { status: 'active', expiredAt: { lte: new Date() } },
      data: { status: 'expired' }
    });
  }

  @Cron(CronExpression.EVERY_HOUR)
  async cleanupOldSecurityNoise() {
    const before = new Date(Date.now() - 90 * 24 * 60 * 60_000);
    await this.prisma.securityLog.deleteMany({ where: { createdAt: { lt: before }, status: 'success' } });
  }
}
