import { NextRequest, NextResponse } from "next/server";
import { ingestAll, ingestSeries } from "@/lib/ingestion";
import { isSeriesKey } from "@/lib/series";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Triggers ingestion. Called both by the dashboard "Refresh data" button
 * and by the external cron every 5 minutes.
 *
 * When CRON_SECRET is set, external callers must present it as
 * `Authorization: Bearer <CRON_SECRET>`. Same-origin requests from the app's
 * own UI are allowed through without it. In local dev (no CRON_SECRET) all
 * requests are allowed.
 */
function isAuthorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return true; // local dev / unset → open

  const auth = req.headers.get("authorization");
  if (auth === `Bearer ${secret}`) return true;

  // Allow the app's own UI (same-origin fetch sends an Origin header matching host).
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host && origin.endsWith(`//${host}`)) return true;

  return false;
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ message: "unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const key = body?.seriesKey;

  if (key && !isSeriesKey(key)) {
    return NextResponse.json({ message: "invalid seriesKey" }, { status: 400 });
  }

  // Await completion so the caller's button can stay in a loading state until
  // every series is done, then refresh. ingestAll runs them in parallel, so
  // this is roughly one EIA round-trip, not five.
  const results = key ? [await ingestSeries(key)] : await ingestAll();

  return NextResponse.json({ scope: key ?? "all", results });
}
