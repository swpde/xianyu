import { Body, Controller, Headers, Inject, Post, UnauthorizedException } from '@nestjs/common';
import { OrdersService } from '../orders/orders.service';
import { SmsProviderAdapter } from '../sms-provider/sms-provider.types';

@Controller('webhook')
export class WebhookController {
  constructor(
    private readonly orders: OrdersService,
    @Inject('SMS_PROVIDER_ADAPTER') private readonly provider: SmsProviderAdapter
  ) {}

  @Post('sms-provider')
  async smsProvider(@Body() body: any, @Headers('x-provider-signature') signature?: string) {
    if (!this.provider.verifyWebhookSignature(body, signature)) throw new UnauthorizedException('Invalid signature');
    const providerOrderId = body.orderId ?? body.providerOrderId;
    const content = body.content ?? body.smsContent;
    const providerMessageId = body.messageId ?? body.providerMessageId;
    const order = await this.orders.saveSms(providerOrderId, content, providerMessageId);
    return { ok: true, orderId: order.id };
  }
}
