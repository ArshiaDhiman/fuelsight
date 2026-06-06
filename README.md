# FuelSight

A small but real full-stack fuel & energy pricing dashboard. Real periodic data
from the U.S. EIA is ingested on a schedule, stored in a read model, and surfaced
through a dashboard whose hardest job is making those numbers **legible and
trustworthy** for a human decision-maker.

## Architecture

```
EIA API v2 (real data: weekly retail, daily spot)
        │
        ▼
Ingestion module (poll → normalize → idempotent upsert)
        │
        ▼
Neon Postgres read model (raw price observations + ingestion run log)
        │
        ▼
Next.js dashboard + API routes (price cards · trends chart · system health)
```

A single Next.js app does everything: API route handlers serve the data and run
ingestion, the dashboard renders it, and the data lives in serverless Postgres
(Neon). Ingestion is triggered two ways:

- **Locally**, a boot-time scheduler (`instrumentation.ts`) runs it on startup
  and every 5 minutes — one process, like running it on your machine.
- **On Vercel** (no persistent process), an external cron — a GitHub Actions
  workflow (`.github/workflows/ingest.yml`) — POSTs to
  `/api/health/ingestion/trigger` every 5 minutes instead.

Three deliberate properties:

1. **Freshness is honest.** We poll EIA far more often than it publishes (a
   5-minute cron), and the dashboard polls our own API every 5 seconds, so the
   interesting question becomes *how stale is what I'm looking at?* The API
   attaches a freshness envelope to every price response and the UI surfaces it.
2. **Ingestion is idempotent and change-aware.** A unique index on
   `(seriesKey, period)` means re-polling the same period never duplicates a
   row. And we only rewrite a row's value when it actually changed — unchanged
   periods just get a `lastFetchedAt` bump. So `ingestedAt` honestly reflects
   when the value last *moved*, while `lastFetchedAt` shows when we last
   *confirmed* it.
3. **Fresh on startup.** Locally the scheduler fetches all series once on boot,
   so the dashboard has current data immediately rather than waiting for the
   first scheduled tick.

## Run locally

Requires Node ≥ 20, an EIA API key
([free, instant](https://www.eia.gov/opendata/register.php)), and a Postgres
connection string (a free [Neon](https://neon.tech) project works great).

```bash
cp .env.example .env          # paste your EIA_API_KEY and DATABASE_URL
npm install
npm run dev                   # Next.js app on :3000 (API + UI + scheduler)
```

Open <http://localhost:3000>. The schema is created automatically on first run.
The app fetches all five series on startup, so data appears right away — but you
can always force a re-fetch with the **Refresh data** button (or the
**System health** → **Trigger ingestion now** button, or `make trigger`).

## Deploy to Vercel

1. Create a free [Neon](https://neon.tech) project and copy its pooled
   `DATABASE_URL`.
2. Push this repo to GitHub and import it into [Vercel](https://vercel.com).
3. In Vercel → Project → Settings → Environment Variables, set `EIA_API_KEY`,
   `DATABASE_URL`, and a `CRON_SECRET` (any random string).
4. In GitHub → repo → Settings → Secrets and variables → Actions, add
   `APP_URL` (your `https://…vercel.app` URL) and `CRON_SECRET` (the same value).
   The `.github/workflows/ingest.yml` cron then drives ingestion every 5 minutes.

## Data

Five series from EIA API v2 — three retail fuels and two crude benchmarks:

| Key | Product | Frequency | Unit |
|---|---|---|---|
| `gas_regular_us` | Regular gasoline (US avg) | weekly | $/gal |
| `gas_premium_us` | Premium gasoline (US avg) | weekly | $/gal |
| `diesel_us` | No. 2 diesel, retail | weekly | $/gal |
| `wti_spot` | WTI crude (Cushing) | daily | $/bbl |
| `brent_spot` | Brent crude (Europe) | daily | $/bbl |

The series registry ([`lib/series.ts`](lib/series.ts)) is the single source of
truth for routes, facets, units, and expected refresh cadence — shared by both
the ingestion logic and the frontend.

## A note on freshness

EIA publishes retail prices weekly (Monday ~5pm ET) and spot prices roughly
daily. Two cadences keep the page live without hammering anything:

- the **backend** re-polls EIA every **5 minutes** (5 series × 12/hr = 60
  requests/hour, well under EIA's ~5,000/hr limit);
- the **frontend** polls **our own** API every **5 seconds**, so the page
  reflects new data without a manual refresh.

The API attaches a freshness envelope to every price response —
`{ ingestedAt, lastFetchedAt, ageHours, isStale }` — and **the frontend trusts
it** rather than computing staleness itself. Two timestamps, two meanings:
`ingestedAt` is when the value last *changed*; `lastFetchedAt` is when we last
*confirmed* it from EIA. The cards tick a live "Checked Ns ago" off
`lastFetchedAt` (climbs each second, resets on the next poll), while `isStale`
(`ageHours > expectedRefreshHours * 1.5`, from `ingestedAt`) is per-series — a
weekly series and a daily series get different thresholds.

## One deliberate tradeoff

Persistence is a thin hand-written query layer over Neon Postgres (the
`@neondatabase/serverless` driver) rather than an ORM. The queries are simple
and the storage contract is deliberate — prices are `numeric(12,4)` read back as
strings so change-detection stays exact, periods are `date`, and timestamps are
`timestamptz`. The schema is created idempotently on first run
(`CREATE TABLE IF NOT EXISTS`). For this read model that's enough; a migration
tool would be the right call once the schema starts evolving against data you
can't lose.

## What I'd do with more time

- **Per-PADD regional breakdowns** (EIA exposes them as additional `duoarea`
  facets) so the dashboard isn't only national averages.
- **A reconciliation job** that re-checks the stored observations against a fresh
  EIA pull on a schedule, to catch any silent drift.
- **Auth** (JWT + a users table) and splitting the ingestion runtime from the API
  runtime, since they have different operational profiles.

## What's intentionally out of scope

No auth (single-user demo), no Redis, no message queue, no microservices. One
Next.js app with a boot-time scheduler is enough. The one property worth
protecting is ingestion **idempotency**, a correctness guarantee verified by
re-running ingestion and confirming the row count is unchanged.
