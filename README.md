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
NestJS ingestion service (scheduled poll → normalize → idempotent upsert)
        │
        ▼
PostgreSQL read model (raw price observations + ingestion run log)
        │
        ▼
Next.js dashboard (price cards · trends chart · system health)
```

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
3. **Fresh on startup.** The ingestion service fetches all series once on boot,
   so the dashboard has current data immediately rather than waiting for the
   first cron tick.

## Run locally

Requires Node ≥ 20, Docker, and an EIA API key
([free, instant](https://www.eia.gov/opendata/register.php)).

```bash
cp .env.example .env          # then paste your key into EIA_API_KEY=
npm install
make db-up                    # start Postgres 16 (waits until healthy)
make migrate                  # apply TypeORM migrations
make api                      # terminal 1 — NestJS API on :3001
make web                      # terminal 2 — Next.js app on :3000
```

Open <http://localhost:3000>. The API fetches all five series on startup, so
data appears right away — but you can always force a re-fetch with the
**Refresh data** button (or the **System health** → **Trigger ingestion now**
button, or `make trigger`).

`make` with no target lists every command (db up/down/reset/psql, migrations,
trigger, etc.).

## Data

Five series from EIA API v2 — three retail fuels and two crude benchmarks:

| Key | Product | Frequency | Unit |
|---|---|---|---|
| `gas_regular_us` | Regular gasoline (US avg) | weekly | $/gal |
| `gas_premium_us` | Premium gasoline (US avg) | weekly | $/gal |
| `diesel_us` | No. 2 diesel, retail | weekly | $/gal |
| `wti_spot` | WTI crude (Cushing) | daily | $/bbl |
| `brent_spot` | Brent crude (Europe) | daily | $/bbl |

The series registry ([`packages/shared/src/series.ts`](packages/shared/src/series.ts))
is the single source of truth for routes, facets, units, and expected refresh
cadence — shared by both the ingestion service and the frontend.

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

Schema changes go through **explicit TypeORM migrations** (`synchronize: false`),
not auto-sync. It's more ceremony per change, but every schema change is
reviewable and reversible — which matters as soon as there's data you can't lose.
For a single-user demo `synchronize: true` would be faster; for anything that
outlives the weekend, migrations are the right call.

## What I'd do with more time

- **Per-PADD regional breakdowns** (EIA exposes them as additional `duoarea`
  facets) so the dashboard isn't only national averages.
- **A reconciliation job** that re-checks the stored observations against a fresh
  EIA pull on a schedule, to catch any silent drift.
- **Auth** (JWT + a users table) and splitting the ingestion runtime from the API
  runtime, since they have different operational profiles.

## What's intentionally out of scope

No auth (single-user demo), no Redis, no message queue, no microservices. One
NestJS app with a cron is enough. The one property worth protecting is ingestion
**idempotency**, a correctness guarantee verified by re-running ingestion and
confirming the row count is unchanged.
