import { BadGatewayException, BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LogsService } from '../logs/logs.service';
import { SmsProviderAdapter } from '../sms-provider/sms-provider.types';
import { CreateActivationCodeDto, BatchActivationCodeDto } from './dto/activation-code.dto';
import { ProviderTestPricesQueryDto, ProviderTestRequestPhoneDto } from './dto/provider-test.dto';

@Injectable()
export class AdminService {
  private readonly lowestPriceCache = new Map<
    string,
    { expiresAt: number; prices: Array<{ countryId: number; price: { cost: number; count: number; physicalCount: number } }> }
  >();

  constructor(private readonly prisma: PrismaService, private readonly logsService: LogsService) {}

  async dashboard() {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const [loginCount, phoneCount, smsCount, providerTotal, providerSuccess] = await Promise.all([
      this.prisma.securityLog.count({ where: { type: 'activation_login_success', createdAt: { gte: start } } }),
      this.prisma.phoneOrder.count({ where: { createdAt: { gte: start } } }),
      this.prisma.smsMessage.count({ where: { createdAt: { gte: start } } }),
      this.prisma.providerRequestLog.count({ where: { createdAt: { gte: start } } }),
      this.prisma.providerRequestLog.count({ where: { createdAt: { gte: start }, status: 'success' } })
    ]);
    return {
      todayActivationUsage: loginCount,
      todayPhoneRequests: phoneCount,
      todaySmsReceived: smsCount,
      providerSuccessRate: providerTotal ? Number(((providerSuccess / providerTotal) * 100).toFixed(2)) : 100
    };
  }

  async createActivationCode(dto: CreateActivationCodeDto) {
    const link = await this.upsertAccessLink(dto.accessLinkSlug);
    return this.prisma.activationCode.create({
      data: {
        accessLinkId: link.id,
        code: dto.code ?? randomCode(),
        maxUsageCount: dto.maxUsageCount,
        expiredAt: new Date(dto.expiredAt),
        allowedServices: dto.allowedServices,
        maxPhoneCount: dto.maxPhoneCount,
        maxSmsCount: dto.maxSmsCount
      }
    });
  }

  async batchCreate(dto: BatchActivationCodeDto) {
    const items = [];
    for (let i = 0; i < dto.count; i += 1) items.push(await this.createActivationCode({ ...dto, code: randomCode() }));
    return items;
  }

  listActivationCodes() {
    return this.prisma.activationCode.findMany({ include: { accessLink: true }, orderBy: { createdAt: 'desc' }, take: 200 });
  }

  updateActivationCode(id: string, data: any) {
    return this.prisma.activationCode.update({ where: { id }, data });
  }

  deleteActivationCode(id: string) {
    return this.prisma.activationCode.delete({ where: { id } });
  }

  listOrders(query: { status?: any }) {
    return this.prisma.phoneOrder.findMany({ where: { status: query.status }, orderBy: { createdAt: 'desc' }, take: 300 });
  }

  async getOrder(id: string) {
    const order = await this.prisma.phoneOrder.findUnique({ where: { id }, include: { smsMessages: true, activationCode: true } });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  logs(type?: string) {
    return Promise.all([
      this.prisma.securityLog.findMany({ where: type ? { type } : undefined, orderBy: { createdAt: 'desc' }, take: 100 }),
      this.prisma.providerRequestLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
      this.prisma.adminOperationLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100 })
    ]).then(([security, provider, admin]) => ({ security, provider, admin }));
  }

  async providerTestRequestPhone(
    provider: SmsProviderAdapter,
    dto: ProviderTestRequestPhoneDto,
    meta: { adminUserId?: string; ip?: string; userAgent?: string }
  ) {
    const livePrice = await this.getLivePrice(provider, dto.serviceName, dto.country);
    if (!livePrice) throw new BadRequestException(`HeroSMS has no price for service ${dto.serviceName} in country ${dto.country}`);
    if (livePrice.physicalCount <= 0) {
      throw new BadRequestException(`HeroSMS physical stock is 0 for service ${dto.serviceName} in country ${dto.country}`);
    }
    if (dto.maxPrice !== undefined && dto.maxPrice > 0 && dto.maxPrice < livePrice.cost) {
      throw new BadRequestException(`maxPrice ${dto.maxPrice} is lower than live price ${livePrice.cost}`);
    }

    const result = await provider.getPhoneNumber({
      serviceName: dto.serviceName,
      activationCodeId: `admin-test:${meta.adminUserId ?? 'unknown'}`,
      country: dto.country,
      operator: dto.operator,
      maxPrice: dto.maxPrice
    });
    await this.logsService.adminOperation({
      adminUserId: meta.adminUserId,
      type: 'provider_test_phone_request',
      ip: meta.ip,
      userAgent: meta.userAgent,
      requestData: dto,
      responseData: { ...result, livePrice },
      status: 'success'
    });
    return { ...result, livePrice };
  }

  async providerTestGetPrices(
    provider: SmsProviderAdapter,
    dto: ProviderTestPricesQueryDto,
    meta: { adminUserId?: string; ip?: string; userAgent?: string }
  ) {
    if (!provider.getPrices) throw new BadGatewayException('Current provider does not support price query');
    const serviceName = dto.serviceName.trim();
    const countryPrices = dto.country === undefined ? null : await provider.getPrices({ serviceName, country: dto.country });
    const current = dto.country === undefined ? null : countryPrices?.[String(dto.country)]?.[serviceName] ?? null;

    await this.logsService.adminOperation({
      adminUserId: meta.adminUserId,
      type: 'provider_test_get_prices',
      ip: meta.ip,
      userAgent: meta.userAgent,
      requestData: dto,
      responseData: { serviceName, country: dto.country, current },
      status: 'success'
    });

    return {
      serviceName,
      country: dto.country,
      current,
      fetchedAt: new Date().toISOString()
    };
  }

  async providerTestGetLowestPrices(
    provider: SmsProviderAdapter,
    dto: ProviderTestPricesQueryDto,
    meta: { adminUserId?: string; ip?: string; userAgent?: string }
  ) {
    if (!provider.getPrices) throw new BadGatewayException('Current provider does not support price query');
    const serviceName = dto.serviceName.trim();
    const prices = await this.getLowestPrices(provider, serviceName);

    await this.logsService.adminOperation({
      adminUserId: meta.adminUserId,
      type: 'provider_test_get_lowest_prices',
      ip: meta.ip,
      userAgent: meta.userAgent,
      requestData: { serviceName },
      responseData: { serviceName, prices },
      status: 'success'
    });

    return {
      serviceName,
      prices,
      mode: 'country-loop',
      fetchedAt: new Date().toISOString()
    };
  }

  private async getLowestPrices(provider: SmsProviderAdapter, serviceName: string) {
    const cached = this.lowestPriceCache.get(serviceName);
    if (cached && cached.expiresAt > Date.now()) return cached.prices;

    const results: Array<{ countryId: number; price: { cost: number; count: number; physicalCount: number } }> = [];
    await runPool(HERO_SMS_COUNTRY_IDS, 12, async (countryId) => {
      try {
        const prices = await provider.getPrices({ serviceName, country: countryId });
        const price = prices[String(countryId)]?.[serviceName];
        if (price && price.physicalCount > 0) results.push({ countryId, price });
      } catch {
        // Some country IDs may be unsupported or temporarily unavailable; skip them.
      }
    });

    const lowest = results
      .sort((a, b) => a.price.cost - b.price.cost || b.price.physicalCount - a.price.physicalCount || b.price.count - a.price.count)
      .slice(0, 10);
    this.lowestPriceCache.set(serviceName, { expiresAt: Date.now() + 60_000, prices: lowest });
    return lowest;
  }

  private async getLivePrice(provider: SmsProviderAdapter, serviceName: string, country: number) {
    if (!provider.getPrices) return null;
    const prices = await provider.getPrices({ serviceName, country });
    return prices[String(country)]?.[serviceName] ?? null;
  }

  async providerTestGetSms(provider: SmsProviderAdapter, providerOrderId: string, meta: { adminUserId?: string; ip?: string; userAgent?: string }) {
    const result = await provider.getSms(providerOrderId);
    await this.logsService.adminOperation({
      adminUserId: meta.adminUserId,
      type: 'provider_test_get_sms',
      ip: meta.ip,
      userAgent: meta.userAgent,
      requestData: { providerOrderId },
      responseData: result,
      status: 'success'
    });
    return result;
  }

  async providerTestRelease(provider: SmsProviderAdapter, providerOrderId: string, meta: { adminUserId?: string; ip?: string; userAgent?: string }) {
    await provider.releaseNumber(providerOrderId);
    await this.logsService.adminOperation({
      adminUserId: meta.adminUserId,
      type: 'provider_test_release',
      ip: meta.ip,
      userAgent: meta.userAgent,
      requestData: { providerOrderId },
      status: 'success'
    });
    return { ok: true };
  }

  private upsertAccessLink(slug: string) {
    return this.prisma.accessLink.upsert({
      where: { slug },
      create: { slug, name: slug },
      update: {}
    });
  }
}

function randomCode() {
  return randomBytes(9).toString('base64url');
}

const HERO_SMS_COUNTRY_IDS = Array.from({ length: 204 }, (_, index) => index + 1);

async function runPool<T>(items: T[], concurrency: number, worker: (item: T) => Promise<void>) {
  let next = 0;
  const runners = Array.from({ length: concurrency }, async () => {
    while (next < items.length) {
      const item = items[next];
      next += 1;
      await worker(item);
    }
  });
  await Promise.all(runners);
}
