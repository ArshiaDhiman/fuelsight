import { z } from "zod";
import type { SeriesDef } from "./series";

/**
 * EIA API v2 client
 * native fetch + AbortController timeout instead of axios/rxjs, same request
 * shape and the same null/non-finite filtering.
 */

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

function apiKey(): string {
  const key = process.env.EIA_API_KEY;
  if (!key) {
    throw new Error("EIA_API_KEY is not set");
  }
  return key;
}

/** Fetch the most recent `fetchLength` rows for a series, newest first. */
export async function fetchSeries(def: SeriesDef): Promise<NormalizedRow[]> {
  const params: Record<string, string> = {
    api_key: apiKey(),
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

  const url = `${EIA_BASE_URL}${def.route}/data?${new URLSearchParams(params)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  let json: unknown;
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`EIA request failed: ${res.status} ${res.statusText}`);
    }
    json = await res.json();
  } finally {
    clearTimeout(timeout);
  }

  const parsed = eiaResponseSchema.parse(json);
  const rows: NormalizedRow[] = [];
  for (const row of parsed.response.data) {
    if (row.value === null || row.value === "") continue;
    const num = typeof row.value === "number" ? row.value : Number(row.value);
    if (!Number.isFinite(num)) continue;
    rows.push({ period: row.period, value: num });
  }

  console.log(`Fetched ${rows.length} rows for ${def.key} (${def.route})`);
  return rows;
}
