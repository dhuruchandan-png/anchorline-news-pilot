# Anchorline news pilot

News-driven **paper** trading pilot (Alpaca paper, 14–18 Dec 2026) for Anchorline Capital. AI reads and writes; code decides and enforces every limit; Alpaca executes; people set rules by email and judge the result. Specs: `docs/anchorline_claude_code_build_prompt.md`, `docs/anchorline_analysis_checks_decisions_map.md`; UI reference: `docs/ui-reference.html`.

Live dashboard (no login): https://anchorline-news-pilot-project-81d9.vercel.app

## What is built
| Area | Built |
| --- | --- |
| Dashboard | A finance deck: cover, Karthik (14 slides in 6 chapters), Family 07 (3), Mr Anand (3), How it works (4), `/trades/[id]` permalinks; each slide has a conclusion title computed from live data, one chart, a "how to read this" panel and a source line; light (default) and dark; JSON API under `/api/*` (unknown paths answer JSON) |
| Engine (pure, tested) | Score, size, risk checks, ATR stops and targets clamped to the stored bands, learning (Beta, primary 1 / corroborating 0.5), number and quote checks, kill switches, conditions and constitution |
| Pipeline | News ingest (PR Newswire RSS, Alpaca news, SEC 8-K), link check, Gemini triage and deep read (3-tool cap) with code guards, entry planner, bracket orders, order sync, exits, flatten, auditor |
| Muted sources | A source with trust below 0.35 can start a trade only with a corroborating item from another source (trust ≥ 0.50) within 24 h |
| Kill switches | Day loss ≥ 3%, equity below $90,000 (closes everything until a verified "resume" email), 3 order rejections in a row. Stored, shown as a red banner, mailed to Karthik |
| Email | Gmail by OAuth (or app password): condition changes with sender checks, answers to questions (number-checked), close-all and close-one commands, threaded replies, evening and final reports, ops alerts to `OPS_EMAIL` |

Without Alpaca keys the jobs record `skipped` with the missing key names (never fake work); without Gemini there are no new entries (exits still run); without Gmail mail is stored as `unsent`; without `SEC_USER_AGENT` the SEC feed is reported as `skipped`.

CI (`.github/workflows/ci.yml`) runs `tsc`, lint and the unit and property tests on every push; none of them needs a key or a database.

**Replay (spec 17).** `npm run replay -- --from 2026-12-09 --to 2026-12-09` runs one day of real Alpaca news through the same triage, deep read, guards, score, sizing and risk checks, fills at the next 5-minute bar, no database and no orders (about $1.30 of model calls per busy day). Wed 9 Dec produced 11 entries from 1,851 headlines; nine of them would have failed the old IEX-volume liquidity rule, which is why daily bars now come from SIP. The scan reads 40 headlines per run, four calls at a time, because a busy day brings about 1,850.

## Not built / known limits
Golden-set evals (the replay script exists). Benzinga is not available through Alpaca news on this account (it returns fiscal.ai). GlobeNewswire and Business Wire answer 403 to an honest client, so they are not used (no User-Agent spoofing). Bracket-leg behaviour, email send/read and the close commands are covered by unit tests only, not yet exercised against live Alpaca or Gmail.

## Scheduling
Vercel rejected a 1-minute cron on this plan, so **one external pinger** calls the tick every minute and `tick` runs whatever is due (email poll 2 min, news 5 min, scan 5 min, exit monitor every minute in session, auditor 10 min, reports 19:30 IST on pilot days and Sat 03:00 IST, flatten Fri 15:45 ET). Every job is idempotent per slot. A gap of more than 10 minutes between ticks during a pilot session sends an ops alert.
```bash
curl -fsS "https://anchorline-news-pilot-project-81d9.vercel.app/api/jobs/tick?key=$CRON_SECRET"
```
Use cron-job.org (free, 1-minute) with that URL. Each job also has its own route, e.g. `/api/jobs/news-ingest`.

## Environment
See `.env.example`. Required to trade: `DATABASE_URL`, `ALPACA_KEY_ID`, `ALPACA_SECRET_KEY` (paper), `GEMINI_API_KEY`, `CRON_SECRET`. Email by OAuth: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, then open `/api/google/connect?key=$ADMIN_SECRET` once and sign in as the pilot mailbox (the refresh token is stored in Neon). Or by app password: `GMAIL_USER`, `GMAIL_APP_PASSWORD`. Optional: `SEC_USER_AGENT` (a contact string SEC requires), `OPS_EMAIL`. `ALPACA_BASE_URL` must be the paper URL or every job refuses to run. `RUN_MODE=dry` blocks order placement; set `RUN_MODE=live` for the pilot.

## Run
```bash
npm i --legacy-peer-deps
npm run migrate            # applies migrations/*.sql to Neon
npm run dev
npm test                   # unit + property tests
```
Find a trade from an Alpaca `client_order_id`: `/trades/<id>` (a trailing `-E`/`-X`/`-F`/`-N`/`-OCO` is accepted).

## Assumptions
Entry day counts as trading day 1 (sell by 15:50 ET on day 3); long-only by default; flatten at pilot end (Fri 15:45 ET); family shares equal (1/14, labelled illustrative); learning uses excess return vs SPY; 19:30 IST report; final report Sat 03:00 IST. A link counts as "opens" on 2xx/3xx; an anti-bot status (401/403/429) counts only for a named list of major publishers, and the stored status is shown on the trade.

## Changelog
- 2026-12-15 Email hardening: a sender counts as verified only on dmarc=pass or a DKIM pass for the sender's own domain (spec 10.2; SPF alone no longer counts); every change needs a quote found in the email; quoted reply history and own, no-reply and auto-generated mail are ignored; a fixed-pattern reader answers when the AI is down; one bad email can no longer block the inbox; field names such as `constructor` are refused instead of crashing. 159 tests including property tests with hostile input.
- 2026-12-15 Inbox: an unclear email from the authorised sender now gets a short reply instead of silence; every outgoing mail carries `Auto-Submitted: auto-generated` so other robots do not answer it; at most 20 replies an hour (loop breaker). `npm run email-eval` runs 20 hostile emails through the real model and checks the code kept every rule (sends nothing). 175 tests.
- 2026-12-15 Order safety: sizing and the risk gate now refuse a zero, negative, NaN or infinite price or quantity (before, a price of 0 sized an infinite order and a quantity of 0 or below passed every check). Extreme tests for kill-switch boundaries, scoring, source learning, stops and the trading calendar added. 212 tests.
- 2026-12-15 Model-output guard: the ticker the model returns is now checked for shape and fully regex-escaped before any lookup (a ticker such as `(` used to throw, and `(a+)+$` could hang on a long article). 237 tests.
- 2026-12-15 Go-live: `RUN_MODE=live` on production (preview deployments stay `dry`, so a branch deploy can never trade on the paper account). No code change.
- 2026-12-15 Scheduler safety (found in the first live smoke test: `email-poll` ran past the 60 s function limit): `tick` now runs jobs in priority order (flatten, exit monitor, snapshots and reports first; scans, news and audit next; mail last), gives each job a deadline and records a timed-out job as an error instead of losing every job behind it; the Gmail poll reuses one access token, reads 10 messages at most and stops after 25 s. 238 tests.
- 2026-12-15 Mailbox safety: the inbox poll now lists only unread mail from the authorised sender (`AUTHORIZED_SENDER`, default squad_1@pg27.mesaschool.co) in both the Gmail API and IMAP paths. The first live poll had read and marked as read 51 unrelated messages in the connected mailbox; other senders' mail is no longer touched.
- 2026-12-15 The 51 messages the first poll had marked read were put back to unread with a one-off route, which was then removed.
- 2026-12-15 Scheduler: `.github/workflows/tick.yml` calls `tick` every minute (needs the repository secret `CRON_SECRET`; a cron-job.org job with the same URL and header can replace it). The Gmail send path was proven with a one-off self-addressed test mail (route removed again).
- 2026-12-15 `OPS_EMAIL` is set on production (failed-job and heartbeat-gap alerts, at most one per key per hour). `SEC_USER_AGENT` stays unset on purpose: the SEC feed shows as skipped.
- 2026-12-15 Scan timing: from the US the first scheduled pre-open scan overran the tick's 45 s deadline (the deadline recorded it as timed out and the rest of the tick ran normally). The scan now starts no new triage call after 20 s and no new deep read after 25 s; unread items stay pending for the next scan.
- 2026-12-15 Order and exit path hardening (none of it had run against live Alpaca yet): the trade row is written before the bracket order, and a failed or timed-out order is looked up by its client order id before it counts as rejected (a timeout can still place an order); a limit entry that part-fills and then expires is booked as the shares actually held; legs of a re-placed OCO belong to their trade; the exit monitor reads the nested bracket legs, ignores ended ones, and one position that fails to sell no longer stops the others; the auditor syncs orders first and treats a pending trade that already holds shares as matching, so a fill from the last seconds cannot raise a false `audit_breach`; the report shows the true trading-day number; a trade's weight is its share of the portfolio when bought. 13 new tests in `tests/trading.test.ts`.
- 2026-12-15 Dashboard: a live pill shows how long ago the data was read (click or press `r` to refresh now; it turns to "Offline, retrying" when a read fails); a short message appears when a trade is bought or sold or trading is halted while the page is open (never after a failed read); keys `1`–`6` switch tabs, `t` toggles the theme; the Trades tab exports the filtered rows as CSV (cells starting with = + - @ are neutralised); clicking a "why skipped" bar opens the News tab filtered to that reason (the news list now holds all 300 items of the last 3 days, so the counts match), with a headline search; the trade drawer lists every stored order with its real `client_order_id` and a copy button (it used to show a made-up `-X` id and call the exit legs GTC).
- 2026-12-15 The Mon 14 Dec quiet-day report (no scheduler was running that day) was sent to squad_1 late, on the user's go-ahead, through a one-off route that was then removed. `buildAndSendReport` now supports a late report: counts are bounded to the report day, the mail opens with why it is late, the subject ends "sent late", and the next report's window ignores it. The tick workflow also starts its own successor, because GitHub's cron did not fire for 45 minutes.
- 2026-12-15 Dashboard rebuilt as a deck, on the user's request ("make it like a fin deck with a few charts that are easy to read and interactive"). Vertical slides with scroll-snap; `←` `→` move, `o` shows all slides, `f` presents full screen, the PDF button prints one slide per page (light theme forced); `?tab=` links still open the right chapter. Titles come from `lib/story.ts` (tested against the same data the charts draw). New charts: horizontal bars with a dashed reference line (funnel, risk, skip reasons), columns (trades per day against the 4-a-day pace, P&L per trade, stacked daily cost), a cash meter; every chart has a tooltip, keyboard focus and a table view. Empty states are written out (no trade yet is a normal state today). Palette follows the dataviz rules; the page keeps the warm paper background the spec asks for. Look-only change: no data, trading or email code was touched. Local check of the no-trades state: `DECK_PREVIEW=empty npm run dev` (ignored in production).
- 2026-12-15 Dashboard accuracy fixes found in a health check: a headline that passed every check and waits for the entry planner at the open (`PASSED_GUARDS`) was shown as "rejected" and counted as a skip reason; it is now "queued" and the Overview title says how many are queued. The funnel's "specific, material event" count no longer includes `NO_SPECIFIC_EVENT` or `NOT_SINGLE_STOCK` items (it used a code name that does not exist, `NOT_SPECIFIC`), and the headlines listed under each stage use the same lists as the counts (`lib/pilot.ts`). Display only: no scoring, trading or email code changed.
- 2026-12-15 Funnel counts are now exact for the whole pilot (one grouped count of final verdicts since Mon 14 Dec, `funnelFrom` in `lib/pilot.ts`) instead of being counted from the latest 300 headlines, which made the numbers drift as the window slid. Stages 4 to 6 were read from a `daily_stats` row that nothing writes, so they would have stayed at 0 after the first trade; they now come from the entry planner's verdicts and from filled trades. The News list says when it shows only the latest 300 of the total. Display only.
