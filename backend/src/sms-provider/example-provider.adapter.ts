import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import crypto from 'crypto';
import { LogsService } from '../logs/logs.service';
import { GetPhoneNumberParams, GetPhoneNumberResult, GetSmsResult, ProviderPrices, SmsProviderAdapter } from './sms-provider.types';

@Injectable()
export class ExampleProviderAdapter implements SmsProviderAdapter {
  private readonly client: AxiosInstance;
  private readonly apiKey: string;
  private readonly secret: string;

  constructor(config: ConfigService, private readonly logs: LogsService) {
    this.apiKey = config.get<string>('SMS_PROVIDER_API_KEY') ?? '';
    this.secret = config.get<string>('SMS_PROVIDER_SECRET') ?? '';
    this.client = axios.create({
      baseURL: config.get<string>('SMS_PROVIDER_BASE_URL') ?? 'https://provider.example.invalid',
      timeout: Number(config.get<string>('SMS_PROVIDER_TIMEOUT_MS') ?? 8000),
      headers: { Authorization: `Bearer ${this.apiKey}` }
    });
  }

  async getPhoneNumber(params: GetPhoneNumberParams): Promise<GetPhoneNumberResult> {
    const started = Date.now();
    try {
      const res = await this.client.post('/numbers', { service: params.serviceName, ref: params.activationCodeId });
      await this.logs.provider({ provider: 'example', endpoint: 'POST /numbers', requestData: params, responseData: res.data, status: 'success', latencyMs: Date.now() - started });
      return {
        providerOrderId: res.data.orderId,
        phoneNumber: res.data.phoneNumber,
        expiresInSeconds: Number(res.data.expiresInSeconds ?? 1200)
      };
    } catch (error: any) {
      await this.logs.provider({ provider: 'example', endpoint: 'POST /numbers', requestData: params, responseData: error.response?.data ?? error.message, status: 'failed', latencyMs: Date.now() - started });
      throw error;
    }
  }

  async getSms(orderId: string): Promise<GetSmsResult> {
    const started = Date.now();
    try {
      const res = await this.client.get(`/orders/${encodeURIComponent(orderId)}/sms`);
      await this.logs.provider({ provider: 'example', endpoint: 'GET /orders/:id/sms', requestData: { orderId }, responseData: res.data, status: 'success', latencyMs: Date.now() - started });
      return {
        received: Boolean(res.data.received),
        content: res.data.content,
        providerMessageId: res.data.messageId
      };
    } catch (error: any) {
      await this.logs.provider({ provider: 'example', endpoint: 'GET /orders/:id/sms', requestData: { orderId }, responseData: error.response?.data ?? error.message, status: 'failed', latencyMs: Date.now() - started });
      throw error;
    }
  }

  async releaseNumber(orderId: string): Promise<void> {
    const started = Date.now();
    try {
      const res = await this.client.post(`/orders/${encodeURIComponent(orderId)}/release`);
      await this.logs.provider({ provider: 'example', endpoint: 'POST /orders/:id/release', requestData: { orderId }, responseData: res.data, status: 'success', latencyMs: Date.now() - started });
    } catch (error: any) {
      await this.logs.provider({ provider: 'example', endpoint: 'POST /orders/:id/release', requestData: { orderId }, responseData: error.response?.data ?? error.message, status: 'failed', latencyMs: Date.now() - started });
      throw error;
    }
  }

  async getPrices(): Promise<ProviderPrices> {
    return {};
  }

  verifyWebhookSignature(payload: unknown, signature?: string): boolean {
    if (!this.secret || !signature) throw new UnauthorizedException('Missing provider signature');
    const digest = crypto.createHmac('sha256', this.secret).update(JSON.stringify(payload)).digest('hex');
    if (digest.length !== signature.length) return false;
    return crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(signature));
  }
}
