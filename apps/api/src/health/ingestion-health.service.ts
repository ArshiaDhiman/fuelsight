import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { IngestionHealth, SERIES, SERIES_KEYS, SeriesKey } from '@fuelsight/shared';
import { IngestionRun } from '../ingestion/entities/ingestion-run.entity';

@Injectable()
export class IngestionHealthService {
  constructor(
    @InjectRepository(IngestionRun)
    private readonly runs: Repository<IngestionRun>,
  ) {}

  async status(): Promise<IngestionHealth> {
    const since = new Date(Date.now() - 24 * 3_600_000);

    const perSeries = await Promise.all(
      SERIES_KEYS.map(async (seriesKey) => {
        const lastRun = await this.runs.findOne({
          where: { seriesKey },
          order: { startedAt: 'DESC' },
        });

        const last24 = await this.runs.find({
          where: { seriesKey, startedAt: MoreThan(since) },
        });
        const rowsLast24h = last24.reduce(
          (acc, r) => acc + r.rowsInserted + r.rowsUpdated,
          0,
        );

        return {
          seriesKey,
          lastRun: lastRun
            ? {
                startedAt: lastRun.startedAt.toISOString(),
                finishedAt: lastRun.finishedAt
                  ? lastRun.finishedAt.toISOString()
                  : null,
                status: lastRun.status,
                rowsInserted: lastRun.rowsInserted,
                rowsUpdated: lastRun.rowsUpdated,
                errorMessage: lastRun.errorMessage,
              }
            : null,
          nextRun: this.nextScheduledRun().toISOString(),
          rowsLast24h,
        };
      }),
    );

    return { perSeries };
  }

  /**
   * Cron runs every 5 minutes (`*​/5 * * * *`) — i.e. at :00, :05, :10, …
   * Round up to the next such boundary.
   */
  private nextScheduledRun(): Date {
    const next = new Date();
    next.setSeconds(0, 0);
    const minutes = next.getMinutes();
    next.setMinutes(minutes + (5 - (minutes % 5)));
    return next;
  }

  isSeriesKey(value: string): value is SeriesKey {
    return value in SERIES;
  }
}
