import {
  BadRequestException,
  Controller,
  Get,
  Query,
} from '@nestjs/common';
import { isSeriesKey, SeriesKey } from '@fuelsight/shared';
import { PriceService } from './price.service';

@Controller('api/prices')
export class PriceController {
  constructor(private readonly prices: PriceService) {}

  @Get('latest')
  latest() {
    return this.prices.latest();
  }

  @Get('history')
  history(
    @Query('seriesKey') seriesKey: string,
    @Query('days') days?: string,
  ) {
    if (!seriesKey || !isSeriesKey(seriesKey)) {
      throw new BadRequestException('valid seriesKey is required');
    }
    const nDays = days ? Math.max(1, Math.min(3650, Number(days))) : 180;
    return this.prices.history(seriesKey as SeriesKey, nDays);
  }
}
