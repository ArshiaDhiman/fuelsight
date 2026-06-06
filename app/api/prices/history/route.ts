import { NextRequest, NextResponse } from "next/server";
import { history } from "@/lib/prices";
import { isSeriesKey } from "@/lib/series";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const seriesKey = req.nextUrl.searchParams.get("seriesKey");
  const days = req.nextUrl.searchParams.get("days");

  if (!seriesKey || !isSeriesKey(seriesKey)) {
    return NextResponse.json(
      { message: "valid seriesKey is required" },
      { status: 400 },
    );
  }
  const nDays = days ? Math.max(1, Math.min(3650, Number(days))) : 180;
  return NextResponse.json(await history(seriesKey, nDays));
}
