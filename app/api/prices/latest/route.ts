import { NextResponse } from "next/server";
import { latest } from "@/lib/prices";

export const runtime = "nodejs";
// never cache this response — always run fresh
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await latest());
}
