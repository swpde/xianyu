import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuthService } from '../auth/auth.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from '../orders/orders.service';
import { RequestPhoneDto } from '../orders/dto/request-phone.dto';
import { ClientLoginDto } from './dto/client-login.dto';

@Controller('client')
export class ClientController {
  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService
  ) {}

  @Post('login')
  login(@Body() dto: ClientLoginDto, @Req() req: Request) {
    return this.auth.clientLogin({ ...dto, ip: req.ip, userAgent: req.headers['user-agent'] });
  }

  @Get('profile')
  @UseGuards(JwtAuthGuard)
  async profile(@CurrentUser() user: any) {
    const code = await this.prisma.activationCode.findUnique({
      where: { id: user.sub },
      include: { phoneOrders: true, smsMessages: true }
    });
    return {
      activationCode: code,
      remainingPhoneCount: code ? Math.max(0, code.maxPhoneCount - code.phoneOrders.length) : 0,
      remainingSmsCount: code ? Math.max(0, code.maxSmsCount - code.smsMessages.length) : 0
    };
  }

  @Post('phone/request')
  @UseGuards(JwtAuthGuard)
  requestPhone(@Body() dto: RequestPhoneDto, @CurrentUser() user: any, @Req() req: Request) {
    return this.orders.requestPhone(user.sub, dto, { ip: req.ip, userAgent: req.headers['user-agent'] });
  }

  @Get('orders/current')
  @UseGuards(JwtAuthGuard)
  current(@CurrentUser() user: any) {
    return this.orders.currentOrder(user.sub);
  }

  @Get('orders/:id')
  @UseGuards(JwtAuthGuard)
  getOrder(@Param('id') id: string, @CurrentUser() user: any) {
    return this.orders.getOrderForClient(user.sub, id);
  }

  @Post('orders/:id/release')
  @UseGuards(JwtAuthGuard)
  release(@Param('id') id: string, @CurrentUser() user: any, @Req() req: Request) {
    return this.orders.releaseOrder(id, { activationCodeId: user.sub, ip: req.ip, userAgent: req.headers['user-agent'] });
  }

  @Get('orders/:id/sms')
  @UseGuards(JwtAuthGuard)
  async sms(@Param('id') id: string, @CurrentUser() user: any) {
    const order = await this.orders.getOrderForClient(user.sub, id);
    return { smsContent: order.smsContent, verificationCode: order.verificationCode, messages: order.smsMessages };
  }
}
