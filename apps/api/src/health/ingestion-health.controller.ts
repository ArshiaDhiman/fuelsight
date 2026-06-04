import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
} from '@nestjs/common';
import { isSeriesKey, SeriesKey } from '@fuelsight/shared';
import { IngestionService } from '../ingestion/ingestion.service';
import { IngestionHealthService } from './ingestion-health.service';

interface TriggerBody {
  seriesKey?: string;
}

@Controller('api/health/ingestion')
export class IngestionHealthController {
  constructor(
    private readonly health: IngestionHealthService,
    private readonly ingestion: IngestionService,
  ) {}

  @Get()
  status() {
    return this.health.status();
  }

  @Post('trigger')
  async trigger(@Body() body: TriggerBody) {
    const key = body?.seriesKey;
    if (key && !isSeriesKey(key)) {
      throw new BadRequestException('invalid seriesKey');
    }

    // Await completion so the caller's button can stay in a loading state
    // until every series is done, then refresh. ingestAll runs them in
    // parallel, so this is roughly one EIA round-trip, not five.
    const results = key
      ? [await this.ingestion.ingestSeries(key as SeriesKey)]
      : await this.ingestion.ingestAll();

    return {
      scope: key ?? 'all',
      results,
    };
  }
}
