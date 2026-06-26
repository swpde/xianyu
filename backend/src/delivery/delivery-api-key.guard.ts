import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import * as crypto from 'crypto';
import { RateLimitService } from '../auth/rate-limit.service';

@Injectable()
export class DeliveryApiKeyGuard implements CanActivate {
  constructor(private readonly config: ConfigService, private readonly rateLimit: RateLimitService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const provided = extractApiKey(req);
    const expected = this.config.get<string>('DELIVERY_API_KEY') ?? '';
    const ip = req.ip ?? req.socket.remoteAddress ?? 'unknown';
    const keyFingerprint = provided ? hashKey(provided).slice(0, 16) : 'missing';

    await this.rateLimit.check(`delivery-api:${keyFingerprint}:${ip}`, 60, 60, { ip, type: 'delivery_api_rate_limit' });

    if (!expected || !provided || !constantTimeEqual(provided, expected)) {
      throw new UnauthorizedException('Invalid delivery API key');
    }
    return true;
  }
}

function extractApiKey(req: Request) {
  const header = req.headers['x-delivery-api-key'];
  const headerValue = Array.isArray(header) ? header[0] : header;
  if (headerValue) return headerValue;

  const auth = req.headers.authorization;
  if (auth?.startsWith('Bearer ')) return auth.slice('Bearer '.length).trim();
  return '';
}

function constantTimeEqual(a: string, b: string) {
  const left = Buffer.from(hashKey(a));
  const right = Buffer.from(hashKey(b));
  return crypto.timingSafeEqual(left, right);
}

function hashKey(value: string) {
  return crypto.createHash('sha256').update(value).digest('hex');
}
