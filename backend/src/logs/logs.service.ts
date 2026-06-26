import { Injectable } from '@nestjs/common';
import { LogStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class LogsService {
  constructor(private readonly prisma: PrismaService) {}

  security(data: {
    type: string;
    activationCodeId?: string;
    ip?: string;
    userAgent?: string;
    requestData?: unknown;
    responseData?: unknown;
    status: LogStatus;
  }) {
    return this.prisma.securityLog.create({ data: data as any });
  }

  adminOperation(data: {
    adminUserId?: string;
    type: string;
    ip?: string;
    userAgent?: string;
    requestData?: unknown;
    responseData?: unknown;
    status: LogStatus;
  }) {
    return this.prisma.adminOperationLog.create({ data: data as any });
  }

  provider(data: {
    provider: string;
    endpoint: string;
    requestData?: unknown;
    responseData?: unknown;
    status: LogStatus;
    latencyMs?: number;
  }) {
    return this.prisma.providerRequestLog.create({ data: data as any });
  }
}
