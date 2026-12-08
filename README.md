# Anchorline news pilot

News-driven **paper** trading pilot (Alpaca paper, 14–18 Dec 2026) for Anchorline Capital. AI reads and writes; code decides and enforces every limit; Alpaca executes; people set rules by email and judge the result. Specs: `docs/anchorline_claude_code_build_prompt.md`, `docs/anchorline_analysis_checks_decisions_map.md`; UI reference: `docs/ui-reference.html`.

## Status
| Done | Not yet (needs credentials / later phase) |
| --- | --- |
| Dashboard: landing, Karthik (6 tabs), Family 07, Mr Anand, How it works, `/trades/[id]` permalink, light/dark, 360px | Supabase schema + `pg_cron`, Alpaca clients, news ingestion |
| Engine (pure, tested): score, size, risk, learning, number check, quote check, conditions + constitution | Gemini reading, bracket orders, exit monitor, auditor |
| JSON API (`/api/*`) with `withErrors` | IMAP/SMTP email, evening and final reports |

The dashboard currently renders **demo data** (`lib/data.ts`, fictional companies; `NEXT_PUBLIC_DEMO=0` switches to the real clock and hides the banner). Trust values in the UI come from the same `lib/engine/learning.ts` the live system will use.

## Run
```bash
npm i --legacy-peer-deps   # create-next-app 15 + React 19 peer ranges
npm run dev
npm test                   # 23 unit + property tests
```
Find a trade from an Alpaca `client_order_id`: `/trades/<id>` (a trailing `-E`/`-X`/`-T1`/`-OCO` is accepted).

## Assumptions
Entry day counts as trading day 1 (sell by 15:50 ET on day 3); long-only by default; family shares equal (1/14, labelled illustrative); learning uses excess return vs SPY; Karthik owns the family-share table.
