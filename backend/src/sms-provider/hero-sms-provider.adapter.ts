import { BadGatewayException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import crypto from 'crypto';
import { LogsService } from '../logs/logs.service';
import { GetPhoneNumberParams, GetPhoneNumberResult, GetSmsResult, ProviderPrices, SmsProviderAdapter } from './sms-provider.types';

type HeroNumberV2Response =
  | {
      activationId: string | number;
      phoneNumber: string;
      activationEndTime?: string;
    }
  | string;

@Injectable()
export class HeroSmsProviderAdapter implements SmsProviderAdapter {
  private readonly client: AxiosInstance;
  private readonly apiKey: string;
  private readonly secret: string;
  private readonly country: number;
  private readonly operator?: string;
  private readonly maxPrice?: number;

  constructor(config: ConfigService, private readonly logs: LogsService) {
    this.apiKey = config.get<string>('SMS_PROVIDER_API_KEY') ?? '';
    this.secret = config.get<string>('SMS_PROVIDER_SECRET') ?? '';
    this.country = Number(config.get<string>('HERO_SMS_COUNTRY') ?? config.get<string>('SMS_PROVIDER_COUNTRY') ?? 0);
    this.operator = config.get<string>('HERO_SMS_OPERATOR') || config.get<string>('SMS_PROVIDER_OPERATOR') || undefined;
    const maxPrice = config.get<string>('HERO_SMS_MAX_PRICE') || config.get<string>('SMS_PROVIDER_MAX_PRICE');
    this.maxPrice = maxPrice ? Number(maxPrice) : undefined;
    this.client = axios.create({
      baseURL: config.get<string>('SMS_PROVIDER_BASE_URL') ?? 'https://hero-sms.com/stubs/handler_api.php',
      timeout: Number(config.get<string>('SMS_PROVIDER_TIMEOUT_MS') ?? 8000)
    });
  }

  async getPhoneNumber(params: GetPhoneNumberParams): Promise<GetPhoneNumberResult> {
    const requestData = this.withAuth({
      action: 'getNumberV2',
      service: params.serviceName,
      country: params.country ?? this.country,
      operator: params.operator ?? this.operator,
      maxPrice: params.maxPrice ?? this.maxPrice
    });
    const data = await this.call<HeroNumberV2Response>('getNumberV2', requestData);

    if (typeof data === 'string') {
      if (data.startsWith('ACCESS_NUMBER:')) return this.parseAccessNumber(data);
      throw new Error(`HeroSMS getNumberV2 failed: ${data}`);
    }
    if (!data.activationId || !data.phoneNumber) throw new Error(`HeroSMS getNumberV2 invalid response: ${JSON.stringify(data)}`);

    return {
      providerOrderId: String(data.activationId),
      phoneNumber: data.phoneNumber,
      expiresInSeconds: secondsUntil(data.activationEndTime) ?? 20 * 60
    };
  }

  async getSms(orderId: string): Promise<GetSmsResult> {
    const v2 = await this.call<any>('getStatusV2', this.withAuth({ action: 'getStatusV2', id: orderId }));
    if (typeof v2 === 'object' && v2 !== null) {
      const smsText = v2.sms?.text;
      const smsCode = v2.sms?.code;
      if (smsText || smsCode) {
        return {
          received: true,
          content: smsText ? String(smsText) : `code: ${smsCode}`,
          providerMessageId: `${orderId}:${v2.sms?.dateTime ?? Date.now()}`
        };
      }
    }
    if (typeof v2 === 'string' && v2.startsWith('STATUS_OK:')) {
      return { received: true, content: `code: ${v2.slice('STATUS_OK:'.length)}` };
    }
    if (typeof v2 === 'string' && v2 !== 'STATUS_WAIT_CODE' && v2 !== 'STATUS_WAIT_RETRY') {
      throw new Error(`HeroSMS getStatusV2 failed: ${v2}`);
    }

    const status = await this.call<string>('getStatus', this.withAuth({ action: 'getStatus', id: orderId }));
    if (status.startsWith('STATUS_OK:')) return { received: true, content: `code: ${status.slice('STATUS_OK:'.length)}` };
    if (status === 'STATUS_WAIT_CODE' || status === 'STATUS_WAIT_RETRY' || status === 'STATUS_WAIT_RESEND') return { received: false };
    if (status === 'STATUS_CANCEL') return { received: false };
    throw new Error(`HeroSMS getStatus failed: ${status}`);
  }

  async releaseNumber(orderId: string): Promise<void> {
    const data = await this.call<string>('setStatus', this.withAuth({ action: 'setStatus', id: orderId, status: 8 }));
    if (data !== 'ACCESS_CANCEL' && data !== 'ACCESS_ACTIVATION') throw new Error(`HeroSMS release failed: ${data}`);
  }

  async getPrices(params: { serviceName?: string; country?: number }): Promise<ProviderPrices> {
    const data = await this.call<ProviderPrices | string>(
      'getPrices',
      this.withAuth({
        action: 'getPrices',
        service: params.serviceName,
        country: params.country
      })
    );
    if (typeof data === 'string') throw new Error(`HeroSMS getPrices failed: ${data}`);
    return data;
  }

  verifyWebhookSignature(payload: unknown, signature?: string): boolean {
    if (!this.secret || !signature) return false;
    const digest = crypto.createHmac('sha256', this.secret).update(JSON.stringify(payload)).digest('hex');
    return digest.length === signature.length && crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(signature));
  }

  private withAuth(params: Record<string, string | number | undefined>) {
    return Object.fromEntries(Object.entries({ ...params, api_key: this.apiKey }).filter(([, value]) => value !== undefined && value !== ''));
  }

  private async call<T>(action: string, params: Record<string, unknown>): Promise<T> {
    const started = Date.now();
    try {
      const res = await this.client.get('', { params, responseType: 'json' });
      await this.logs.provider({
        provider: 'hero-sms',
        endpoint: `GET ${action}`,
        requestData: redactApiKey(params),
        responseData: res.data,
        status: 'success',
        latencyMs: Date.now() - started
      });
      return res.data as T;
    } catch (error: any) {
      const providerError = error.response?.data ?? error.message;
      await this.logs.provider({
        provider: 'hero-sms',
        endpoint: `GET ${action}`,
        requestData: redactApiKey(params),
        responseData: providerError,
        status: 'failed',
        latencyMs: Date.now() - started
      });
      throw new BadGatewayException(formatProviderError(providerError));
    }
  }

  private parseAccessNumber(value: string): GetPhoneNumberResult {
    const [, activationId, phoneNumber] = value.split(':');
    if (!activationId || !phoneNumber) throw new Error(`HeroSMS getNumber invalid response: ${value}`);
    return { providerOrderId: activationId, phoneNumber, expiresInSeconds: 20 * 60 };
  }
}

function secondsUntil(value?: string) {
  if (!value) return null;
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return null;
  return Math.max(60, Math.floor((timestamp - Date.now()) / 1000));
}

function redactApiKey(params: Record<string, unknown>) {
  return { ...params, api_key: params.api_key ? '[redacted]' : undefined };
}

function formatProviderError(error: unknown) {
  if (typeof error === 'string') return `HeroSMS error: ${error}`;
  if (error && typeof error === 'object') {
    const data = error as Record<string, unknown>;
    const title = data.title ? String(data.title) : 'PROVIDER_ERROR';
    const details = data.details ? String(data.details) : JSON.stringify(data);
    return `HeroSMS error: ${title} - ${details}`;
  }
  return 'HeroSMS provider request failed';
}
