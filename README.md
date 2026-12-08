# Anchorline news pilot

News-driven **paper** trading pilot (Alpaca paper, 14–18 Dec 2026) for Anchorline Capital. AI reads and writes; code decides and enforces every limit; Alpaca executes; people set rules by email and judge the result. Specs: `docs/anchorline_claude_code_build_prompt.md`, `docs/anchorline_analysis_checks_decisions_map.md`; UI reference: `docs/ui-reference.html`.

Live dashboard (no login): https://anchorline-news-pilot-project-81d9.vercel.app

## Status
| Built and tested | Built, needs keys to run | Not built |
| --- | --- | --- |
| Dashboard (landing, Karthik 6 tabs, Family 07, Mr Anand, How it works, `/trades/[id]`), reading Neon | Alpaca client (paper-only), asset/price data, bracket orders, order sync, exits, snapshots, auditor | Close-position and question handling by email (replies say "not supported yet") |
| Engine: score, size, risk, learning, number and quote checks, conditions + constitution | Gemini triage and deep read (3-tool cap), reason writer with number check | Corroboration for muted sources; ATR-based stops (fixed 5% / 10% for now) |
| News ingest (PR Newswire RSS), link check, AI-output guards, schedule, report builder, sender check | Gmail send/receive, evening and final reports | Benzinga via Alpaca news, SEC 8-K fetch (parser exists), golden-set eval and replay |

Without Alpaca keys the jobs record `skipped` with the missing key names (never fake work); without Gemini there are no new entries (exits still run); without Gmail mail is stored as `unsent`.

## Scheduling
Vercel rejected a 1-minute cron on this plan, so **one external pinger** calls the tick every minute and `tick` runs whatever is due (email poll 2 min, news 5 min, scan 5 min, exit monitor every minute in session, auditor 10 min, reports 19:30 IST / Sat 03:00 IST, flatten Fri 15:45 ET). Every job is idempotent per slot.
```bash
curl -fsS "https://anchorline-news-pilot-project-81d9.vercel.app/api/jobs/tick?key=$CRON_SECRET"
```
Use cron-job.org (free, 1-minute) with that URL. Each job also has its own route, e.g. `/api/jobs/news-ingest`.

## Environment
See `.env.example`. Required to trade: `DATABASE_URL`, `ALPACA_KEY_ID`, `ALPACA_SECRET_KEY` (paper), `GEMINI_API_KEY`, `CRON_SECRET`. Email: `GMAIL_USER`, `GMAIL_APP_PASSWORD` (2-Step Verification app password). `ALPACA_BASE_URL` must be the paper URL or every job refuses to run. `RUN_MODE=dry` blocks order placement.

## Run
```bash
npm i --legacy-peer-deps
npm run migrate            # applies migrations/*.sql to Neon
npm run dev
npm test                   # unit + property tests
```
Find a trade from an Alpaca `client_order_id`: `/trades/<id>` (a trailing `-E`/`-X`/`-F`/`-OCO` is accepted).

## Assumptions
Entry day counts as trading day 1 (sell by 15:50 ET on day 3); long-only by default; flatten at pilot end (Fri 15:45 ET); family shares equal (1/14, labelled illustrative); learning uses excess return vs SPY; 19:30 IST report; final report Sat 03:00 IST. GlobeNewswire and Business Wire returned 403 to an honest client, so they are not used (no User-Agent spoofing).
