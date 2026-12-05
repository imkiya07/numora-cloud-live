import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { NumbersService } from './numbers.service';
import { CreateOrderDto, SearchNumbersDto } from '../common/dto';
import { JwtGuard } from '../common/guards';
import { PrismaService } from '../prisma/prisma.service';
import { HttpStatus } from '@nestjs/common';
import { ApiError } from '../common/errors';

@Controller('numbers')
@UseGuards(JwtGuard)
export class NumbersController {
  constructor(private numbers: NumbersService, private prisma: PrismaService) {}

  @Get('search')
  search(@Query() q: any) {
    const dto: SearchNumbersDto = {
      countryCode: q.countryCode || '',
      type: q.type,
      areaCode: q.areaCode,
      sms: q.sms === 'true' ? true : q.sms === 'false' ? false : undefined,
      voice: q.voice === 'true' ? true : q.voice === 'false' ? false : undefined,
    };
    return this.numbers.search(dto);
  }

  @Post('orders')
  createOrder(@Body() dto: CreateOrderDto, @Req() req: any) {
    return this.numbers.createOrder(req.user, dto);
  }

  @Get('orders')
  myOrders(@Req() req: any) {
    return this.numbers.myOrders(req.user.id);
  }

  @Get('orders/:id')
  async myOrder(@Param('id') id: string, @Req() req: any) {
    const order = await this.prisma.numberOrder.findFirst({ where: { id, userId: req.user.id } });
    if (!order) throw new ApiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Order not found.');
    return order;
  }

  @Get()
  mine(@Req() req: any) {
    return this.numbers.myNumbers(req.user.id);
  }

  @Post(':id/release')
  release(@Param('id') id: string, @Req() req: any) {
    return this.numbers.release(req.user.id, id);
  }
}
