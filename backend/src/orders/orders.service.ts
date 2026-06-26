import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PhoneOrderStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SmsProviderAdapter } from '../sms-provider/sms-provider.types';
import { extractVerificationCode } from '../common/utils/code-extractor';
import { RateLimitService } from '../auth/rate-limit.service';
import { LogsService } from '../logs/logs.service';
import { RequestPhoneDto } from './dto/request-phone.dto';

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rateLimit: RateLimitService,
    private readonly logs: LogsService,
    @Inject('SMS_PROVIDER_ADAPTER') private readonly provider: SmsProviderAdapter
  ) {}

  async requestPhone(activationCodeId: string, request: string | RequestPhoneDto, meta?: { ip?: string; userAgent?: string }) {
    const serviceName = typeof request === 'string' ? request : request.serviceName;
    await this.rateLimit.check(`phone-request-code:${activationCodeId}`, 1, 60, { ...meta, activationCodeId, type: 'phone_request_code_limit' });
    const code = await this.prisma.activationCode.findUnique({ where: { id: activationCodeId } });
    if (!code || code.status !== 'active') throw new ForbiddenException('Activation code unavailable');
    if (code.expiredAt <= new Date()) throw new ForbiddenException('Activation code expired');
    if (!Array.isArray(code.allowedServices) || !code.allowedServices.includes(serviceName)) throw new ForbiddenException('Service not allowed');

    const [phoneCount, smsCount] = await Promise.all([
      this.prisma.phoneOrder.count({ where: { activationCodeId } }),
      this.prisma.smsMessage.count({ where: { activationCodeId } })
    ]);
    if (phoneCount >= code.maxPhoneCount) {
      await this.lockIfExceeded(activationCodeId, 'phone_quota_exceeded', meta);
      throw new ForbiddenException('Phone quota exceeded');
    }
    if (smsCount >= code.maxSmsCount) {
      await this.lockIfExceeded(activationCodeId, 'sms_quota_exceeded', meta);
      throw new ForbiddenException('SMS quota exceeded');
    }

    const result = await this.provider.getPhoneNumber({
      serviceName,
      activationCodeId,
      country: typeof request === 'string' ? undefined : request.country,
      operator: typeof request === 'string' ? undefined : request.operator,
      maxPrice: typeof request === 'string' ? undefined : request.maxPrice
    });
    const order = await this.prisma.phoneOrder.create({
      data: {
        activationCodeId,
        providerOrderId: result.providerOrderId,
        phoneNumber: result.phoneNumber,
        serviceName,
        expiredAt: new Date(Date.now() + result.expiresInSeconds * 1000)
      }
    });
    await this.logs.security({ type: 'phone_requested', activationCodeId, ip: meta?.ip, userAgent: meta?.userAgent, requestData: { serviceName }, responseData: { orderId: order.id }, status: 'success' });
    return order;
  }

  async currentOrder(activationCodeId: string) {
    return this.prisma.phoneOrder.findFirst({
      where: { activationCodeId, status: 'waiting_sms', expiredAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' }
    });
  }

  async getOrderForClient(activationCodeId: string, orderId: string) {
    const order = await this.prisma.phoneOrder.findUnique({ where: { id: orderId }, include: { smsMessages: true } });
    if (!order || order.activationCodeId !== activationCodeId) throw new NotFoundException('Order not found');
    return order;
  }

  async releaseOrder(orderId: string, actor: { activationCodeId?: string; adminUserId?: string; ip?: string; userAgent?: string }) {
    const order = await this.prisma.phoneOrder.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    if (actor.activationCodeId && order.activationCodeId !== actor.activationCodeId) throw new ForbiddenException('Cannot release this order');
    if (['received', 'expired', 'cancelled'].includes(order.status)) return order;
    await this.provider.releaseNumber(order.providerOrderId);
    const updated = await this.prisma.phoneOrder.update({ where: { id: orderId }, data: { status: 'cancelled' } });
    await this.logs.security({ type: 'phone_released', activationCodeId: order.activationCodeId, ip: actor.ip, userAgent: actor.userAgent, status: 'success' });
    return updated;
  }

  async saveSms(providerOrderId: string, content: string, providerMessageId?: string) {
    const order = await this.prisma.phoneOrder.findUnique({ where: { providerOrderId } });
    if (!order) throw new NotFoundException('Provider order not found');
    if (order.status !== PhoneOrderStatus.waiting_sms) return order;
    const verificationCode = extractVerificationCode(content);
    await this.prisma.smsMessage.create({
      data: { activationCodeId: order.activationCodeId, phoneOrderId: order.id, providerMessageId, content, verificationCode }
    });
    return this.prisma.phoneOrder.update({
      where: { id: order.id },
      data: { status: 'received', smsContent: content, verificationCode }
    });
  }

  async pollWaitingOrders(limit = 50) {
    const orders = await this.prisma.phoneOrder.findMany({
      where: { status: 'waiting_sms', expiredAt: { gt: new Date() } },
      orderBy: { createdAt: 'asc' },
      take: limit
    });
    for (const order of orders) {
      const sms = await this.provider.getSms(order.providerOrderId);
      await this.prisma.phoneOrder.update({ where: { id: order.id }, data: { lastPolledAt: new Date() } });
      if (sms.received && sms.content) await this.saveSms(order.providerOrderId, sms.content, sms.providerMessageId);
    }
    return orders.length;
  }

  async expireOrders() {
    return this.prisma.phoneOrder.updateMany({
      where: { status: 'waiting_sms', expiredAt: { lte: new Date() } },
      data: { status: 'expired' }
    });
  }

  private async lockIfExceeded(activationCodeId: string, type: string, meta?: { ip?: string; userAgent?: string }) {
    await this.prisma.activationCode.update({ where: { id: activationCodeId }, data: { status: 'locked' } });
    await this.logs.security({ type, activationCodeId, ip: meta?.ip, userAgent: meta?.userAgent, status: 'blocked' });
  }
}
