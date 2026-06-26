import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { LogsService } from '../logs/logs.service';

@Injectable()
export class RateLimitService {
  private readonly redis: Redis;

  constructor(config: ConfigService, private readonly logs: LogsService) {
    this.redis = new Redis(config.get<string>('REDIS_URL') ?? 'redis://localhost:6379');
  }

  async check(key: string, limit: number, ttlSeconds: number, meta?: { ip?: string; type?: string; activationCodeId?: string }) {
    const count = await this.redis.incr(key);
    if (count === 1) await this.redis.expire(key, ttlSeconds);
    if (count > limit) {
      await this.logs.security({
        type: meta?.type ?? 'rate_limit',
        ip: meta?.ip,
        activationCodeId: meta?.activationCodeId,
        requestData: { key, limit, ttlSeconds },
        status: 'blocked'
      });
      throw new HttpException('Too many requests', HttpStatus.TOO_MANY_REQUESTS);
    }
  }
}
