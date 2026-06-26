import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuthService } from '../auth/auth.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AdminGuard } from '../common/guards/admin.guard';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { OrdersService } from '../orders/orders.service';
import { SmsProviderAdapter } from '../sms-provider/sms-provider.types';
import { AdminService } from './admin.service';
import { AdminLoginDto } from './dto/admin-login.dto';
import { BatchActivationCodeDto, CreateActivationCodeDto } from './dto/activation-code.dto';
import { ProviderTestPricesQueryDto, ProviderTestRequestPhoneDto } from './dto/provider-test.dto';

@Controller('admin')
export class AdminController {
  constructor(
    private readonly auth: AuthService,
    private readonly admin: AdminService,
    private readonly orders: OrdersService,
    @Inject('SMS_PROVIDER_ADAPTER') private readonly provider: SmsProviderAdapter
  ) {}

  @Post('login')
  login(@Body() dto: AdminLoginDto, @Req() req: Request) {
    return this.auth.adminLogin({ ...dto, ip: req.ip, userAgent: req.headers['user-agent'] });
  }

  @Get('dashboard')
  @UseGuards(JwtAuthGuard, AdminGuard)
  dashboard() {
    return this.admin.dashboard();
  }

  @Post('activation-codes')
  @UseGuards(JwtAuthGuard, AdminGuard)
  createCode(@Body() dto: CreateActivationCodeDto) {
    return this.admin.createActivationCode(dto);
  }

  @Post('activation-codes/batch')
  @UseGuards(JwtAuthGuard, AdminGuard)
  batch(@Body() dto: BatchActivationCodeDto) {
    return this.admin.batchCreate(dto);
  }

  @Get('activation-codes')
  @UseGuards(JwtAuthGuard, AdminGuard)
  listCodes() {
    return this.admin.listActivationCodes();
  }

  @Patch('activation-codes/:id')
  @UseGuards(JwtAuthGuard, AdminGuard)
  updateCode(@Param('id') id: string, @Body() dto: any) {
    return this.admin.updateActivationCode(id, dto);
  }

  @Delete('activation-codes/:id')
  @UseGuards(JwtAuthGuard, AdminGuard)
  deleteCode(@Param('id') id: string) {
    return this.admin.deleteActivationCode(id);
  }

  @Get('orders')
  @UseGuards(JwtAuthGuard, AdminGuard)
  listOrders(@Query('status') status?: string) {
    return this.admin.listOrders({ status });
  }

  @Get('orders/:id')
  @UseGuards(JwtAuthGuard, AdminGuard)
  getOrder(@Param('id') id: string) {
    return this.admin.getOrder(id);
  }

  @Post('orders/:id/release')
  @UseGuards(JwtAuthGuard, AdminGuard)
  release(@Param('id') id: string, @CurrentUser() user: any, @Req() req: Request) {
    return this.orders.releaseOrder(id, { adminUserId: user.sub, ip: req.ip, userAgent: req.headers['user-agent'] });
  }

  @Get('logs')
  @UseGuards(JwtAuthGuard, AdminGuard)
  logs(@Query('type') type?: string) {
    return this.admin.logs(type);
  }

  @Post('provider-test/phone/request')
  @UseGuards(JwtAuthGuard, AdminGuard)
  requestProviderPhone(@Body() dto: ProviderTestRequestPhoneDto, @CurrentUser() user: any, @Req() req: Request) {
    return this.admin.providerTestRequestPhone(this.provider, dto, { adminUserId: user.sub, ip: req.ip, userAgent: req.headers['user-agent'] });
  }

  @Get('provider-test/prices')
  @UseGuards(JwtAuthGuard, AdminGuard)
  getProviderPrices(@Query() dto: ProviderTestPricesQueryDto, @CurrentUser() user: any, @Req() req: Request) {
    return this.admin.providerTestGetPrices(this.provider, dto, { adminUserId: user.sub, ip: req.ip, userAgent: req.headers['user-agent'] });
  }

  @Get('provider-test/lowest-prices')
  @UseGuards(JwtAuthGuard, AdminGuard)
  getProviderLowestPrices(@Query() dto: ProviderTestPricesQueryDto, @CurrentUser() user: any, @Req() req: Request) {
    return this.admin.providerTestGetLowestPrices(this.provider, dto, { adminUserId: user.sub, ip: req.ip, userAgent: req.headers['user-agent'] });
  }

  @Get('provider-test/orders/:providerOrderId/sms')
  @UseGuards(JwtAuthGuard, AdminGuard)
  getProviderSms(@Param('providerOrderId') providerOrderId: string, @CurrentUser() user: any, @Req() req: Request) {
    return this.admin.providerTestGetSms(this.provider, providerOrderId, { adminUserId: user.sub, ip: req.ip, userAgent: req.headers['user-agent'] });
  }

  @Post('provider-test/orders/:providerOrderId/release')
  @UseGuards(JwtAuthGuard, AdminGuard)
  releaseProviderPhone(@Param('providerOrderId') providerOrderId: string, @CurrentUser() user: any, @Req() req: Request) {
    return this.admin.providerTestRelease(this.provider, providerOrderId, { adminUserId: user.sub, ip: req.ip, userAgent: req.headers['user-agent'] });
  }
}
