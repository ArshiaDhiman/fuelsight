import { Injectable, Logger, OnApplicationBootstrap } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import {
  RUN_HISTORY_LIMIT,
  SERIES,
  SERIES_KEYS,
  SeriesKey,
} from "@fuelsight/shared";
import { EiaClient } from "./eia.client";
import { PriceObservation } from "./entities/price-observation.entity";
import { IngestionRun } from "./entities/ingestion-run.entity";

export interface IngestResult {
  seriesKey: SeriesKey;
  status: "success" | "failure";
  rowsInserted: number;
  rowsUpdated: number;
  errorMessage?: string;
}

@Injectable()
export class IngestionService implements OnApplicationBootstrap {
  private readonly logger = new Logger(IngestionService.name);

  constructor(
    private readonly eia: EiaClient,
    @InjectRepository(PriceObservation)
    private readonly observations: Repository<PriceObservation>,
    @InjectRepository(IngestionRun)
    private readonly runs: Repository<IngestionRun>,
  ) {}

  /**
   * Fetch fresh data once on startup so the dashboard has current data
   * immediately instead of waiting up to 5 minutes for the first cron tick.
   * Fire-and-forget: don't block app boot on the EIA round-trip.
   */
  onApplicationBootstrap() {
    this.logger.log("Startup ingest: fetching fresh data…");
    this.ingestAll().catch((err) =>
      this.logger.error(`Startup ingest failed: ${err}`),
    );
  }

  /**
   * Poll every series every 5 minutes. Deliberately more often than EIA
   * publishes (weekly retail, daily spot) — we poll often and let the UI
   * surface staleness honestly. 5 series × 12 polls/hour = 60 requests/hour,
   * well under EIA's ~5,000/hour limit.
   */
  @Cron("*/5 * * * *")
  async pollAll() {
    await this.ingestAll();
  }

  /**
   * Ingest all series concurrently. Each ingestSeries handles its own errors
   * and returns a result (never throws), so one failure doesn't sink the rest.
   */
  async ingestAll(): Promise<IngestResult[]> {
    return Promise.all(SERIES_KEYS.map((key) => this.ingestSeries(key)));
  }

  /**
   * The single ingestion path. Fetch a series, upsert by (seriesKey, period)
   * so re-polling the same period updates rather than duplicates, and record
   * the run. Reused by the cron and the manual trigger.
   */
  async ingestSeries(seriesKey: SeriesKey): Promise<IngestResult> {
    const def = SERIES[seriesKey];
    const run = await this.runs.save(
      this.runs.create({ seriesKey, status: "success" }),
    );

    try {
      const rows = await this.eia.fetchSeries(def);
      const now = new Date();

      // Load existing (period, value) so we can tell new vs changed vs
      // unchanged. The ::text cast makes pg return 'YYYY-MM-DD' strings.
      const periods = rows.map((r) => r.period);
      const existing = periods.length
        ? await this.observations
            .createQueryBuilder("o")
            .select(["o.period::text AS period", "o.value AS value"])
            .where("o.seriesKey = :seriesKey", { seriesKey })
            .andWhere("o.period IN (:...periods)", { periods })
            .getRawMany<{ period: string; value: string }>()
        : [];
      const existingValue = new Map(
        existing.map((e) => [String(e.period).slice(0, 10), e.value]),
      );

      // Categorise: insert new periods, update only those whose value moved,
      // and for unchanged periods bump lastFetchedAt only (no value rewrite).
      const toUpsert: Array<Record<string, unknown>> = [];
      const unchangedPeriods: string[] = [];
      let inserted = 0;
      let changed = 0;

      for (const r of rows) {
        const value = r.value.toFixed(4);
        const prev = existingValue.get(r.period);
        if (prev === undefined) {
          inserted++;
          toUpsert.push({
            seriesKey,
            period: r.period,
            value,
            unit: def.unit,
            sourceFetchId: run.id,
            ingestedAt: now,
            lastFetchedAt: now,
          });
        } else if (Number(prev) !== r.value) {
          // Value actually moved — refresh value + when it changed.
          changed++;
          toUpsert.push({
            seriesKey,
            period: r.period,
            value,
            unit: def.unit,
            sourceFetchId: run.id,
            ingestedAt: now,
            lastFetchedAt: now,
          });
        } else {
          unchangedPeriods.push(r.period);
        }
      }

      if (toUpsert.length) {
        await this.observations.upsert(toUpsert, ["seriesKey", "period"]);
      }

      // One cheap UPDATE for all unchanged rows: record that we checked, but
      // don't rewrite the price or its change-time.
      if (unchangedPeriods.length) {
        await this.observations
          .createQueryBuilder()
          .update()
          .set({ lastFetchedAt: now })
          .where("seriesKey = :seriesKey", { seriesKey })
          .andWhere("period IN (:...unchangedPeriods)", { unchangedPeriods })
          .execute();
      }

      run.finishedAt = new Date();
      run.status = "success";
      run.rowsInserted = inserted;
      run.rowsUpdated = changed;
      await this.runs.save(run);

      await this.pruneRuns(seriesKey);

      this.logger.log(
        `Ingested ${seriesKey}: ${inserted} new, ${changed} changed, ` +
          `${unchangedPeriods.length} unchanged`,
      );

      return {
        seriesKey,
        status: "success",
        rowsInserted: inserted,
        rowsUpdated: changed,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      run.finishedAt = new Date();
      run.status = "failure";
      run.errorMessage = message;
      await this.runs.save(run);
      await this.pruneRuns(seriesKey);
      this.logger.error(`Ingestion failed for ${seriesKey}: ${message}`);
      return {
        seriesKey,
        status: "failure",
        rowsInserted: 0,
        rowsUpdated: 0,
        errorMessage: message,
      };
    }
  }

  /**
   * Keep only the newest RUN_HISTORY_LIMIT runs for a series, deleting older
   * ones. Called after every run so the table self-prunes and never grows
   * unbounded. We delete by id rather than offset so it's a single statement.
   */
  private async pruneRuns(seriesKey: SeriesKey): Promise<void> {
    const survivors = await this.runs
      .createQueryBuilder("r")
      .select("r.id", "id")
      .where("r.seriesKey = :seriesKey", { seriesKey })
      .orderBy("r.startedAt", "DESC")
      .limit(RUN_HISTORY_LIMIT)
      .getRawMany<{ id: string }>();

    if (survivors.length < RUN_HISTORY_LIMIT) return;

    await this.runs
      .createQueryBuilder()
      .delete()
      .where("seriesKey = :seriesKey", { seriesKey })
      .andWhere("id NOT IN (:...ids)", { ids: survivors.map((s) => s.id) })
      .execute();
  }
}
