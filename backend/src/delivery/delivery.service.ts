import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LogsService } from '../logs/logs.service';
import { DeliveryCardDto } from './dto/delivery-card.dto';

type DeliveryResponse = {
  data: string;
  content: string;
  card: string;
  success: true;
  orderNo: string;
  idempotent: boolean;
};

type DeliveryCode = {
  code: string;
  expiredAt: Date;
  maxPhoneCount: number;
  maxSmsCount: number;
};

type RawDeliveryOrder = {
  id: string;
  externalOrderNo: string;
};

@Injectable()
export class DeliveryService {
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService, private readonly logs: LogsService) {}

  async issueCard(dto: DeliveryCardDto, meta: { ip?: string; userAgent?: string }): Promise<DeliveryResponse> {
    const normalized = this.normalize(dto);
    const existing = await this.findExisting(normalized.externalOrderNo);
    if (existing) {
      const response = this.responseFromCodes(existing.externalOrderNo, existing.activationCodes, true);
      await this.logs.security({
        type: 'delivery_card_idempotent',
        ip: meta.ip,
        userAgent: meta.userAgent,
        requestData: this.safeRequest(dto),
        responseData: { orderNo: response.orderNo, codeCount: existing.activationCodes.length },
        status: 'success'
      });
      return response;
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const now = new Date();
        const link = await tx.accessLink.upsert({
          where: { slug: normalized.accessLinkSlug },
          create: { slug: normalized.accessLinkSlug, name: normalized.accessLinkSlug },
          update: {}
        });

        const deliveryOrderId = randomId('del');
        await tx.$executeRaw`
          INSERT INTO delivery_orders
            (id, external_order_no, quantity, service_name, buyer_id, buyer_remark, status, request_data, created_at, updated_at)
          VALUES
            (
              ${deliveryOrderId},
              ${normalized.externalOrderNo},
              ${normalized.quantity},
              ${normalized.serviceName},
              ${normalized.buyerId ?? null},
              ${normalized.buyerRemark ?? null},
              'delivered',
              ${JSON.stringify(this.safeRequest(dto))},
              ${now},
              ${now}
            )
        `;

        const codes: DeliveryCode[] = [];
        for (let index = 0; index < normalized.quantity; index += 1) {
          const code = {
            code: randomCdk(),
            expiredAt: normalized.expiredAt,
            maxPhoneCount: normalized.maxPhoneCount,
            maxSmsCount: normalized.maxSmsCount
          };
          await tx.$executeRaw`
            INSERT INTO activation_codes
              (
                id, code, access_link_id, delivery_order_id, max_usage_count, used_count, expired_at, status,
                allowed_services, max_phone_count, max_sms_count, created_at, updated_at
              )
            VALUES
              (
                ${randomId('act')},
                ${code.code},
                ${link.id},
                ${deliveryOrderId},
                ${normalized.maxUsageCount},
                0,
                ${code.expiredAt},
                'active',
                ${JSON.stringify([normalized.serviceName])},
                ${code.maxPhoneCount},
                ${code.maxSmsCount},
                ${now},
                ${now}
              )
          `;
          codes.push(code);
        }

        const response = this.responseFromCodes(normalized.externalOrderNo, codes, false);
        await tx.$executeRaw`
          UPDATE delivery_orders
          SET response_data = ${JSON.stringify({ orderNo: response.orderNo, codeCount: codes.length, cards: codes.map((code) => code.code) })},
              updated_at = ${new Date()}
          WHERE id = ${deliveryOrderId}
        `;
        await tx.securityLog.create({
          data: {
            type: 'delivery_card_created',
            ip: meta.ip,
            userAgent: meta.userAgent,
            requestData: this.safeRequest(dto),
            responseData: { orderNo: response.orderNo, codeCount: codes.length },
            status: 'success'
          }
        });
        return response;
      });
    } catch (error) {
      const created = await this.findExisting(normalized.externalOrderNo);
      if (created) return this.responseFromCodes(created.externalOrderNo, created.activationCodes, true);
      throw error;
    }
  }

  private normalize(dto: DeliveryCardDto) {
    const externalOrderNo = (dto.orderNo ?? dto.externalOrderNo ?? dto.tradeNo ?? '').trim();
    if (!externalOrderNo) throw new BadRequestException('orderNo is required');

    const maxBatchSize = Number(this.config.get<string>('DELIVERY_MAX_BATCH_SIZE') ?? 20);
    const quantity = dto.quantity ?? 1;
    if (quantity > maxBatchSize) throw new BadRequestException(`quantity must be <= ${maxBatchSize}`);

    const serviceName = (dto.serviceName ?? this.config.get<string>('DELIVERY_DEFAULT_SERVICE') ?? 'tg').trim();
    if (!serviceName) throw new BadRequestException('serviceName is required');

    const expiredHours = dto.expiredHours ?? Number(this.config.get<string>('DELIVERY_DEFAULT_EXPIRED_HOURS') ?? 24);
    return {
      externalOrderNo,
      quantity,
      serviceName,
      buyerId: dto.buyerId,
      buyerRemark: dto.buyerRemark,
      accessLinkSlug: dto.accessLinkSlug ?? this.config.get<string>('DELIVERY_DEFAULT_ACCESS_LINK_ID') ?? 'abc123',
      maxUsageCount: dto.maxUsageCount ?? Number(this.config.get<string>('DELIVERY_DEFAULT_MAX_USAGE_COUNT') ?? 3),
      maxPhoneCount: dto.maxPhoneCount ?? Number(this.config.get<string>('DELIVERY_DEFAULT_MAX_PHONE_COUNT') ?? 1),
      maxSmsCount: dto.maxSmsCount ?? Number(this.config.get<string>('DELIVERY_DEFAULT_MAX_SMS_COUNT') ?? 1),
      expiredAt: new Date(Date.now() + expiredHours * 60 * 60 * 1000)
    };
  }

  private async findExisting(externalOrderNo: string) {
    const orders = await this.prisma.$queryRaw<RawDeliveryOrder[]>`
      SELECT id, external_order_no AS externalOrderNo
      FROM delivery_orders
      WHERE external_order_no = ${externalOrderNo}
      LIMIT 1
    `;
    const order = orders[0];
    if (!order) return null;

    const activationCodes = await this.prisma.$queryRaw<DeliveryCode[]>`
      SELECT
        code,
        expired_at AS expiredAt,
        max_phone_count AS maxPhoneCount,
        max_sms_count AS maxSmsCount
      FROM activation_codes
      WHERE delivery_order_id = ${order.id}
      ORDER BY created_at ASC
    `;
    return { externalOrderNo: order.externalOrderNo, activationCodes };
  }

  private responseFromCodes(orderNo: string, codes: Array<{ code: string; expiredAt: Date; maxPhoneCount: number; maxSmsCount: number }>, idempotent: boolean) {
    if (codes.length === 0) throw new BadRequestException('Delivery order has no activation codes');
    const publicUrl = this.config.get<string>('PUBLIC_CLIENT_URL') ?? 'http://localhost:5173/dashboard';
    const lines = codes.map((code, index) => {
      const prefix = codes.length > 1 ? `CDK${index + 1}` : 'CDK';
      return `${prefix}:${code.code}\n使用地址:${publicUrl}\n有效期:${formatDate(code.expiredAt)}`;
    });
    const content = lines.join('\n\n');
    return {
      data: content,
      content,
      card: codes.map((code) => code.code).join('\n'),
      success: true as const,
      orderNo,
      idempotent
    };
  }

  private safeRequest(dto: DeliveryCardDto) {
    return {
      orderNo: dto.orderNo,
      externalOrderNo: dto.externalOrderNo,
      tradeNo: dto.tradeNo,
      serviceName: dto.serviceName,
      quantity: dto.quantity,
      buyerId: dto.buyerId,
      buyerRemark: dto.buyerRemark,
      maxPhoneCount: dto.maxPhoneCount,
      maxSmsCount: dto.maxSmsCount,
      maxUsageCount: dto.maxUsageCount,
      expiredHours: dto.expiredHours,
      accessLinkSlug: dto.accessLinkSlug
    };
  }
}

function randomCdk() {
  const raw = crypto.randomBytes(6).toString('hex').toUpperCase();
  return `SMS-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

function randomId(prefix: string) {
  return `${prefix}_${crypto.randomBytes(12).toString('hex')}`;
}

function formatDate(value: Date) {
  const pad = (input: number) => String(input).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())} ${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`;
}
