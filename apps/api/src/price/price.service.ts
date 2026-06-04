import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import {
  Freshness,
  LatestPrice,
  SERIES,
  SERIES_KEYS,
  SeriesKey,
} from "@fuelsight/shared";
import { PriceObservation } from "../ingestion/entities/price-observation.entity";

@Injectable()
export class PriceService {
  constructor(
    @InjectRepository(PriceObservation)
    private readonly observations: Repository<PriceObservation>,
  ) {}

  async latest(): Promise<LatestPrice[]> {
    const out: LatestPrice[] = [];
    for (const seriesKey of SERIES_KEYS) {
      const row = await this.observations.findOne({
        where: { seriesKey },
        order: { period: "DESC" },
      });
      if (!row) continue;
      out.push({
        seriesKey,
        label: SERIES[seriesKey].label,
        period: String(row.period).slice(0, 10),
        value: Number(row.value),
        unit: row.unit,
        freshness: this.freshness(row.ingestedAt, row.lastFetchedAt, seriesKey),
      });
    }
    return out;
  }

  async history(
    seriesKey: SeriesKey,
    days: number,
  ): Promise<{ period: string; value: number }[]> {
    const since = new Date();
    since.setDate(since.getDate() - days);
    const sinceStr = since.toISOString().slice(0, 10);

    const rows = await this.observations
      .createQueryBuilder("o")
      // Cast date to text so pg returns 'YYYY-MM-DD', not a Date object.
      .select(["o.period::text AS period", "o.value AS value"])
      .where("o.seriesKey = :seriesKey", { seriesKey })
      .andWhere("o.period >= :since", { since: sinceStr })
      .orderBy("o.period", "ASC")
      .getRawMany<{ period: string; value: string }>();

    return rows.map((r) => ({
      period: String(r.period).slice(0, 10),
      value: Number(r.value),
    }));
  }

  private freshness(
    ingestedAt: Date,
    lastFetchedAt: Date | null,
    seriesKey: SeriesKey,
  ): Freshness {
    // Age and staleness are about the VALUE (ingestedAt = when it last
    // changed), not when we last polled. lastFetchedAt is surfaced separately
    // so the UI can also show "we checked N seconds ago".
    const ageHours = (Date.now() - ingestedAt.getTime()) / 3_600_000;
    const expected = SERIES[seriesKey].expectedRefreshHours;
    return {
      ingestedAt: ingestedAt.toISOString(),
      lastFetchedAt: (lastFetchedAt ?? ingestedAt).toISOString(),
      ageHours: Math.round(ageHours * 10) / 10,
      isStale: ageHours > expected * 1.5,
    };
  }
}
