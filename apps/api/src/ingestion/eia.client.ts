import { HttpService } from "@nestjs/axios";
import { Injectable, Logger } from "@nestjs/common";
import { firstValueFrom } from "rxjs";
import { z } from "zod";
import type { SeriesDef } from "@fuelsight/shared";

const EIA_BASE_URL = "https://api.eia.gov/v2/";

// EIA returns `value` as a string; period as YYYY-MM-DD
const eiaRowSchema = z
  .object({
    period: z.string(),
    value: z.union([z.string(), z.number()]).nullable(),
  })
  .passthrough();

const eiaResponseSchema = z.object({
  response: z.object({
    data: z.array(eiaRowSchema),
  }),
});

export interface NormalizedRow {
  period: string;
  value: number;
}

@Injectable()
export class EiaClient {
  private readonly logger = new Logger(EiaClient.name);

  constructor(private readonly http: HttpService) {}

  private get apiKey(): string {
    const key = process.env.EIA_API_KEY;
    if (!key) {
      throw new Error("EIA_API_KEY is not set");
    }
    return key;
  }

  /** Fetch the most recent `fetchLength` rows for a series, newest first. */
  async fetchSeries(def: SeriesDef): Promise<NormalizedRow[]> {
    const params: Record<string, string> = {
      api_key: this.apiKey,
      frequency: def.frequency,
      "data[0]": "value",
      "sort[0][column]": "period",
      "sort[0][direction]": "desc",
      length: String(def.fetchLength),
    };

    for (const [facet, values] of Object.entries(def.facets)) {
      values.forEach((v, i) => {
        params[`facets[${facet}][${i}]`] = v;
      });
    }

    const url = `${EIA_BASE_URL}${def.route}/data`;
    const { data } = await firstValueFrom(
      this.http.get(url, { params, timeout: 20000 }),
    );

    const parsed = eiaResponseSchema.parse(data);
    const rows: NormalizedRow[] = [];
    for (const row of parsed.response.data) {
      if (row.value === null || row.value === "") continue;
      const num = typeof row.value === "number" ? row.value : Number(row.value);
      if (!Number.isFinite(num)) continue;
      rows.push({ period: row.period, value: num });
    }

    this.logger.log(
      `Fetched ${rows.length} rows for ${def.key} (${def.route})`,
    );
    return rows;
  }
}
