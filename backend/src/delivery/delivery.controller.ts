import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { DeliveryApiKeyGuard } from './delivery-api-key.guard';
import { DeliveryService } from './delivery.service';
import { DeliveryCardDto } from './dto/delivery-card.dto';

@Controller('delivery')
@UseGuards(DeliveryApiKeyGuard)
export class DeliveryController {
  constructor(private readonly delivery: DeliveryService) {}

  @Post('card')
  issueCardByPost(@Body() dto: DeliveryCardDto, @Req() req: Request) {
    return this.delivery.issueCard(dto, { ip: req.ip, userAgent: req.headers['user-agent'] });
  }

  @Get('card')
  issueCardByGet(@Query() dto: DeliveryCardDto, @Req() req: Request) {
    return this.delivery.issueCard(dto, { ip: req.ip, userAgent: req.headers['user-agent'] });
  }
}
