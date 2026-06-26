import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ActivationCodeStatus, AdminRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { LogsService } from '../logs/logs.service';
import { RateLimitService } from './rate-limit.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly rateLimit: RateLimitService,
    private readonly logs: LogsService
  ) {}

  async clientLogin(input: { linkId: string; code: string; ip?: string; userAgent?: string }) {
    await this.rateLimit.check(`client-login-ip:${input.ip}`, 10, 60, { ip: input.ip, type: 'client_login_ip_limit' });
    await this.rateLimit.check(`client-login-code:${input.code}`, 5, 60, { ip: input.ip, type: 'client_login_code_limit' });

    const activationCode = await this.prisma.activationCode.findUnique({
      where: { code: input.code },
      include: { accessLink: true }
    });
    if (!activationCode || activationCode.accessLink.slug !== input.linkId) {
      await this.logs.security({ type: 'activation_login_invalid', ip: input.ip, userAgent: input.userAgent, status: 'failed' });
      throw new UnauthorizedException('Invalid activation code');
    }
    if (activationCode.status !== ActivationCodeStatus.active) throw new UnauthorizedException('Activation code is not active');
    if (activationCode.expiredAt <= new Date()) {
      await this.prisma.activationCode.update({ where: { id: activationCode.id }, data: { status: 'expired' } });
      throw new UnauthorizedException('Activation code expired');
    }
    if (activationCode.usedCount >= activationCode.maxUsageCount) {
      await this.prisma.activationCode.update({ where: { id: activationCode.id }, data: { status: 'locked' } });
      await this.logs.security({ type: 'activation_usage_exceeded', activationCodeId: activationCode.id, ip: input.ip, status: 'blocked' });
      throw new UnauthorizedException('Activation code usage exceeded');
    }

    await this.prisma.activationCode.update({
      where: { id: activationCode.id },
      data: { usedCount: { increment: 1 } }
    });
    await this.logs.security({ type: 'activation_login_success', activationCodeId: activationCode.id, ip: input.ip, userAgent: input.userAgent, status: 'success' });

    const token = await this.jwt.signAsync({ sub: activationCode.id, type: 'client', linkId: input.linkId });
    return { token, activationCode: sanitizeActivation(activationCode) };
  }

  async adminLogin(input: { username: string; password: string; ip?: string; userAgent?: string }) {
    await this.rateLimit.check(`admin-login-ip:${input.ip}`, 8, 60, { ip: input.ip, type: 'admin_login_ip_limit' });
    const admin = await this.prisma.adminUser.findUnique({ where: { username: input.username } });
    if (!admin) throw new UnauthorizedException('Invalid credentials');
    if (admin.lockedUntil && admin.lockedUntil > new Date()) throw new UnauthorizedException('Admin account is temporarily locked');

    const ok = await bcrypt.compare(input.password, admin.passwordHash);
    if (!ok) {
      const failedLogins = admin.failedLogins + 1;
      await this.prisma.adminUser.update({
        where: { id: admin.id },
        data: {
          failedLogins,
          lockedUntil: failedLogins >= 5 ? new Date(Date.now() + 15 * 60_000) : null
        }
      });
      await this.logs.adminOperation({ adminUserId: admin.id, type: 'admin_login_failed', ip: input.ip, userAgent: input.userAgent, status: 'failed' });
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.prisma.adminUser.update({ where: { id: admin.id }, data: { failedLogins: 0, lockedUntil: null } });
    await this.logs.adminOperation({ adminUserId: admin.id, type: 'admin_login_success', ip: input.ip, userAgent: input.userAgent, status: 'success' });
    const token = await this.jwt.signAsync({ sub: admin.id, type: 'admin', role: admin.role });
    return { token, user: { id: admin.id, username: admin.username, role: admin.role } };
  }

  assertAdminRole(role: AdminRole, allowed: AdminRole[]) {
    if (!allowed.includes(role)) throw new BadRequestException('Insufficient role');
  }
}

function sanitizeActivation(code: any) {
  return {
    id: code.id,
    status: code.status,
    allowedServices: code.allowedServices,
    maxPhoneCount: code.maxPhoneCount,
    maxSmsCount: code.maxSmsCount,
    expiredAt: code.expiredAt
  };
}
