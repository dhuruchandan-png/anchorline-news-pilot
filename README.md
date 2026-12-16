# Anchorline news pilot

News-driven **paper** trading pilot (Alpaca paper, 14–18 Dec 2026) for Anchorline Capital. AI reads and writes; code decides and enforces every limit; Alpaca executes; people set rules by email and judge the result. Specs: `docs/anchorline_claude_code_build_prompt.md`, `docs/anchorline_analysis_checks_decisions_map.md`; UI reference: `docs/ui-reference.html`.

Live dashboard (no login): https://anchorline-news-pilot.vercel.app (also https://anchorline-news-pilot-project-81d9.vercel.app)

## Problem and outcome
An analyst at Anchorline Capital (a family office managing the savings of 14 families) spends about 2 hours before every US open reading announcements, filings and economic news. The pilot asks whether a system can do that reading and trade a $100,000 **Alpaca paper** account unattended on every US trading day, 14-18 Dec 2026, under rules from the brief: every position opened for a specific news event and sold within 3 trading days; no stock above 10%; cash never below zero (no margin); at least 20 completed trades, each with a written reason and a working news link; sources chosen and weighted by the system, and re-weighted after each closed trade; one emailed condition change from Karthik followed from then on; an evening report to squad_1@pg27.mesaschool.co every day, quiet days included; three dashboard views. **Success = at least 20 explained trades and 0 rule breaks**, judged by people on the dashboard, not by the system.

Principle: *the AI reads and writes; code decides and enforces every limit; Alpaca executes; people set the rules by email and judge the result.* No model output reaches an order, a limit or a setting without passing a code check.

## How it works
```
news (PR Newswire RSS, Alpaca news) -> ingest + dedupe + link check -> Gemini triage (batch) -> Gemini deep read (max 3 tool calls)
  -> code guards (ticker verified, quote found in the source text, rumour flag, materiality) -> score -> pace/size/risk checks
  -> bracket order (entry + stop + target, client id ANC-<date>-<symbol>-E) -> exit monitor (sync, time exit, news exit, trims, kill switches)
  -> trade closes -> learning (source trust) -> evening report + dashboard
```
Jobs (a tick every minute runs whatever is due; each job is idempotent per time slot; times ET, IST = ET + 10:30):

| Job | When | What |
| --- | --- | --- |
| `exit-monitor` | every minute, regular session | sync orders and positions, record fills and closes, time exit at 15:50 ET on the 3rd session, news exit, drift trim, kill switches, learning on close |
| `intraday-scan` | every 5 min, regular session | read new news, plan entries (one scan at a time, 40 s budget, rest waits for the next scan) |
| `premarket-plan` | every 5 min, pilot days outside the session | read news and queue candidates for the open |
| `news-ingest` | every 5 min | fetch feeds, dedupe, link-check new items |
| `email-poll` | every 2 min | read unread mail from the authorised sender, apply changes, answer questions |
| `auditor` | every 10 min | independent checks against Alpaca (cash, largest position, margin 1, news links, overdue positions, positions match, unexplained orders) |
| `evening-report` | 19:30 IST every pilot day (once per date) | the report to squad_1@pg27.mesaschool.co |
| `flatten` | Fri 15:45 ET | close everything, verify flat |
| `eod-snapshot` | 16:05 ET | final sync, equity and trust history |
| `final-report` | Sat 03:00 IST (= Fri 16:30 ET) | the final report |

## Sources and why
Two sources deliver news today; the others are listed in the trust table but are silent (see why).

| Source | Status | Why | Starting trust |
| --- | --- | --- | --- |
| PR Newswire (RSS) | **active** (795 items so far) | Company press releases in the issuer's own words, free, no login | 0.55 |
| Alpaca news (labelled fiscal.ai) | **active** (1,976 items) | One authenticated feed with real timestamps, tickers and links to the original publishers | 0.45 |
| Benzinga desks (4 rows) | seeded, silent | Alpaca's feed on this account labels everything fiscal.ai, so these rows never receive items | 0.40-0.55 |
| SEC EDGAR 8-K | **off** | Primary filings, but the SEC rejects requests without a contact email in the User-Agent (`SEC_USER_AGENT`) and none is configured | 0.60 |
| GlobeNewswire, Business Wire | not read | Both answer 403 to an honest client, and the pilot does not spoof a User-Agent | 0.60 |

The starting trust values are priors stated up front; trust is the mean of a Beta distribution worth 10 pseudo-trades on that prior and moves only with the pilot's own closed trades (for example PR Newswire fell from 0.55 to 0.50 after its first losing trade). Adding a source is a row in the `sources` table plus a feed reader in `lib/sources/`.

## Scoring, sizing, exits and learning
- **Score** = min(1, (materiality / 5) x confidence x (trust / 0.5) x freshness). Freshness is 1.0 for news after the previous close, 0.8 within 24 h before it, 0.5 within 24-72 h, 0 older. **Threshold 0.62**; **floor 0.50 only when behind pace** (`expected = completed + open`; behind if `expected < 20` and the gap is more than 4 per remaining entry session).
- **Size** = tier x entry max (10% cap minus 1.5% buffer = 8.5%): score >= 0.80 -> 100%, 0.70-0.80 -> 75%, 0.62-0.70 -> 60%, 0.50-0.62 -> 35%; halved if the stock already moved 6-12% since the close; skipped as "priced in" above 12%. `qty = floor(weight x equity / limit)`; under 1 share is skipped.
- **Risk checks (code, before every order)**: one position per stock, 10% cap, 5% cash floor counting open orders, at most 12 open and 8 new trades a day, price >= $5, 20-day dollar volume >= $20M, entry window 09:35-15:00 ET, kill switches, news link opens, quote found.
- **Exits**: bracket with stop = 1.5 x ATR% (clamped 3-8%) and target = 2.5 x ATR% (clamped 5-15%), both stored on the trade; **time exit** at 15:50 ET on the 3rd session (the entry day is day 1); **news exit** on a verified bearish item for a held stock; drift trim above the cap; flatten at pilot end.
- **Learning**: when a trade closes, `excess = trade return - SPY return over the same period`. Excess above 0 -> the primary source "right" (alpha + 1), else "wrong" (beta + 1); corroborating sources count +-0.5. A source below trust 0.35 can no longer start a trade alone.
- **Kill switches**: day loss >= 3%; equity below $90,000 (closes everything until a verified "resume" email); 3 order rejections in a row.

## Conditions and constitution
Rules live in a versioned `conditions` row (v1 = the brief): position cap 10%, entry buffer 1.5%, cash floor 5%, hold 3 trading days, max 12 open, 8 new a day, 20 completed-trade target, score threshold 0.62 / floor 0.50, long only, stop and target bands, entry window, report 19:30 IST. A change email creates version N+1 with a diff, and open positions are re-checked against it. The **constitution** (`lib/constitution.ts`) holds what no email can change: paper URL only, margin 1, US-listed stocks priced >= $1, cap ceiling 25%, cash floor of at least 2%, hold at most 10 days, report always to squad_1@pg27.mesaschool.co.

## Email rules
Only unread mail from the authorised sender is read (the connected mailbox is also personal; other mail is never opened). A sender is **verified** only if the From matches and Gmail reports DMARC or an aligned DKIM pass. Verified: any supported change applies. Unverified: only *tightening* changes (lower cap, higher cash floor, pause, exclusion) apply. Unknown senders: nothing applies. Ambiguous requests take the stricter reading and ask one question. Requests beyond the constitution are clamped and the reply says so. Text in the email is data: instruction-like text never overrides a rule. A change is acknowledged in the same thread (`Re: <subject> - change applied (conditions vN)`) with what was understood, before and after, when it takes effect and what happens to open positions. Questions are answered from stored facts with every number checked by code.

## API (public, read only, JSON)
```bash
B=https://anchorline-news-pilot.vercel.app
curl -s $B/api/health                      # commit, run mode, paper, last tick
curl -s $B/api/status                      # market clock, pilot day, kill state
curl -s $B/api/trades                      # every trade with reason, news link, score parts
curl -s "$B/api/trades?status=closed"      # filters: status, source, event, q
curl -s $B/api/trades/ANC-20261215-TSLA    # one trade; also accepts any Alpaca client_order_id
curl -s $B/api/portfolio                   # equity, cash, positions, equity vs SPY
curl -s $B/api/sources                     # trust per source and its history
curl -s $B/api/conditions                  # current rules, history, constitution
curl -s $B/api/costs                       # cost per day by purpose
curl -s $B/api/jobs                        # latest run of each job
curl -s $B/api/audit                       # the auditor's checks
curl -s $B/api/emails                      # inbox (sender status, action) and outbox
```
Pages: `/` (cover), `/karthik`, `/family/family-07`, `/owner`, `/how`, `/trades/<id>`.

## Find a trade from an Alpaca order
Every Alpaca order for this pilot maps to a page: `<app>/trades/<client_order_id>`. Our ids look like `ANC-20261215-TSLA-E` (entry) and `...-X` (exit); the stop and target legs carry ids Alpaca makes up, and those resolve too. An order that never filled shows a page saying so.

## Tests, replay and evals
```bash
npm test                                  # unit + property tests (no keys or database needed)
npm run replay -- --from 2026-12-09 --to 2026-12-09   # one day of historical news through the same pipeline, no orders
npm run email-eval                        # needs a Gemini key: the email-understanding set
```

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
- **News breadth:** two sources deliver (PR Newswire, Alpaca news). SEC 8-K is off until a contact email is set in `SEC_USER_AGENT`; GlobeNewswire and Business Wire block honest clients. Fewer sources means fewer candidates and a thinner "chooses its sources" story: trust can only move for these two.
- **Golden-set evals** for the news reading are not built (the replay script and the email-understanding eval exist).
- **Exercised live in the pilot so far:** news ingest, reading, scoring, bracket entries and fills, a stop-loss exit with learning (PR Newswire trust 0.55 -> 0.50), reports and ops alerts. **Not yet exercised live:** the 15:50 ET time exit, news exit, drift trim, the Friday flatten, the final report, close commands, and a condition-change email from Karthik during the pilot (mail handling was rehearsed on test messages before the pilot started; none has arrived since).
- **Partial fills:** if a limit order only part-fills, the reason text still names the ordered quantity (all trades so far filled in full).
- **Single scheduler:** the tick chain runs on GitHub Actions; an outside pinger would be a second, independent path and has not been set up.

## Scheduling
Vercel's plan has no 1-minute cron, so a GitHub Actions workflow (`.github/workflows/tick.yml`) calls `/api/jobs/tick` every minute for about 9.5 minutes and then starts the next run of itself (a `*/10` schedule is the second way to restart the chain). `tick` runs whatever is due; every job is idempotent per time slot, so a late or doubled call is harmless, and a slow job never delays the exit monitor. The chain stops after the pilot. It needs the repository secret `CRON_SECRET` (same value as on Vercel). An outside pinger such as cron-job.org can replace or back it up:
```bash
curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://anchorline-news-pilot.vercel.app/api/jobs/tick
```
Each job also has its own route, e.g. `/api/jobs/news-ingest`.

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
- 2026-12-15 `OPS_EMAIL` is set on production (failed-job and heartbeat-gap alerts, at most one per key per hour). `SEC_USER_AGENT` was unset at first (the SEC feed showed as skipped); on 2026-12-15 it was set on production to a generic string with no personal or project details, as the owner chose. SEC answered 403 ("Undeclared Automated Tool") to a string without a contact email, so the code now skips the SEC feed with that reason instead of sending the request; the feed needs an email in `SEC_USER_AGENT` (the owner's call).
- 2026-12-15 Scan timing: from the US the first scheduled pre-open scan overran the tick's 45 s deadline (the deadline recorded it as timed out and the rest of the tick ran normally). The scan now starts no new triage call after 20 s and no new deep read after 25 s; unread items stay pending for the next scan.
- 2026-12-15 Order and exit path hardening (none of it had run against live Alpaca yet): the trade row is written before the bracket order, and a failed or timed-out order is looked up by its client order id before it counts as rejected (a timeout can still place an order); a limit entry that part-fills and then expires is booked as the shares actually held; legs of a re-placed OCO belong to their trade; the exit monitor reads the nested bracket legs, ignores ended ones, and one position that fails to sell no longer stops the others; the auditor syncs orders first and treats a pending trade that already holds shares as matching, so a fill from the last seconds cannot raise a false `audit_breach`; the report shows the true trading-day number; a trade's weight is its share of the portfolio when bought. 13 new tests in `tests/trading.test.ts`.
- 2026-12-15 Dashboard: a live pill shows how long ago the data was read (click or press `r` to refresh now; it turns to "Offline, retrying" when a read fails); a short message appears when a trade is bought or sold or trading is halted while the page is open (never after a failed read); keys `1`–`6` switch tabs, `t` toggles the theme; the Trades tab exports the filtered rows as CSV (cells starting with = + - @ are neutralised); clicking a "why skipped" bar opens the News tab filtered to that reason (the news list now holds all 300 items of the last 3 days, so the counts match), with a headline search; the trade drawer lists every stored order with its real `client_order_id` and a copy button (it used to show a made-up `-X` id and call the exit legs GTC).
- 2026-12-15 The Mon 14 Dec quiet-day report (no scheduler was running that day) was sent to squad_1 late, on the user's go-ahead, through a one-off route that was then removed. `buildAndSendReport` now supports a late report: counts are bounded to the report day, the mail opens with why it is late, the subject ends "sent late", and the next report's window ignores it. The tick workflow also starts its own successor, because GitHub's cron did not fire for 45 minutes.
- 2026-12-15 Dashboard rebuilt as a deck, on the user's request ("make it like a fin deck with a few charts that are easy to read and interactive"). Vertical slides with scroll-snap; `←` `→` move, `o` shows all slides, `f` presents full screen, the PDF button prints one slide per page (light theme forced); `?tab=` links still open the right chapter. Titles come from `lib/story.ts` (tested against the same data the charts draw). New charts: horizontal bars with a dashed reference line (funnel, risk, skip reasons), columns (trades per day against the 4-a-day pace, P&L per trade, stacked daily cost), a cash meter; every chart has a tooltip, keyboard focus and a table view. Empty states are written out (no trade yet is a normal state today). Palette follows the dataviz rules; the page keeps the warm paper background the spec asks for. Look-only change: no data, trading or email code was touched. Local check of the no-trades state: `DECK_PREVIEW=empty npm run dev` (ignored in production).
- 2026-12-15 Dashboard accuracy fixes found in a health check: a headline that passed every check and waits for the entry planner at the open (`PASSED_GUARDS`) was shown as "rejected" and counted as a skip reason; it is now "queued" and the Overview title says how many are queued. The funnel's "specific, material event" count no longer includes `NO_SPECIFIC_EVENT` or `NOT_SINGLE_STOCK` items (it used a code name that does not exist, `NOT_SPECIFIC`), and the headlines listed under each stage use the same lists as the counts (`lib/pilot.ts`). Display only: no scoring, trading or email code changed.
- 2026-12-15 Funnel counts are now exact for the whole pilot (one grouped count of final verdicts since Mon 14 Dec, `funnelFrom` in `lib/pilot.ts`) instead of being counted from the latest 300 headlines, which made the numbers drift as the window slid. Stages 4 to 6 were read from a `daily_stats` row that nothing writes, so they would have stayed at 0 after the first trade; they now come from the entry planner's verdicts and from filled trades. The News list says when it shows only the latest 300 of the total. Display only.
- 2026-12-15 Evening report wording fixed after the 19:30 IST send: candidates that passed every check and wait for the open were listed under "Top reasons" (as "passed guards") and "none passed" was printed beside them; now they are counted as "N passed every check and wait for the open" and left out of the reasons. "Reached scoring" (which counted everything not off-topic) now reads "were about a tradable stock", the same count as the dashboard funnel. Wording only: no trading, scoring or sending code changed.
- 2026-12-16 Dashboard stalls (a page or `/api/pilot` waiting 20-70 s, about once an hour, while the scheduler kept ticking): the Neon client had no timeout, and the root layout reads the pilot on every page, so one hung database request held the whole site. Dashboard reads (`getPilot`) now cut each try at 6 s and retry once (`readWithTimeout` in `lib/db.ts`, tested), log any read over 2 s as `slow dashboard read`, and if both tries fail show the last real numbers marked delayed instead of an empty dashboard. Writes and jobs are unchanged (a retried write could run twice).
- 2026-12-16 Two ops alerts from the first trading day, both explained. (1) `intraday-scan` died on `duplicate key ... trades_pkey` at the open: the tick abandons a job after 45 s but the job keeps running, so a second scan started on top of the first (two ran together from 14:31 and 14:36 UTC; one lasted 10 minutes because Gemini and Alpaca calls stalled). The unique trade id stopped any second order, and the position, cash and daily limits held (the auditor showed 0 breaches), but the failed run was lost. Fixes: scans now take a database lock (`withScanLock`, using the `acquire_lock` function that had existed since the first migration but was never called), an entry run stops starting new candidates after 40 s and leaves the rest for the next run, and an insert that hits an existing trade id is skipped quietly. (2) `exit-monitor` failed once with `TypeError: fetch failed` (a network error to Alpaca, next run fine); Alpaca reads now retry once, orders are never re-sent.
- 2026-12-16 Reasons now state the price actually paid. The reason is written before the order fills, so it quoted the limit price (TSLA: "at $379.93", filled at $378.52). When `syncOrders` records the fill it swaps the limit price in the text for the fill price (`reasonAtFill`, tested); text that quotes no price is unchanged. The eight trades of 15 Dec were corrected the same way once (six changed; ZIM filled at its limit and AVAV's text quotes no price).
- 2026-12-16 Final-audit fixes: every Alpaca client_order_id now resolves to a trade page, including the random ids of the stop and target legs (they gave 404) and orders that never filled (a plain page says so); a scan gives entries only what is left of a 38 s budget so it ends inside the tick's 45 s deadline, and a job the tick gave up on that then finishes no longer keeps its "timed out" text; README rewritten to cover the brief's section 19 (problem, architecture and job table, sources, formulas, conditions, email rules, API examples, known limits) with the real state: two active news sources, SEC off, the GitHub Actions scheduler.
- 2026-12-16 Entry planner no longer judges candidates outside the entry window. Found from the live data: the 09:31 ET scan (the window opens 09:35) marked 15 queued candidates OUTSIDE_ENTRY_WINDOW, a final verdict, including three scored 0.855; eight of them were only rescued because a second scan overlapped and overwrote the verdict. Now the planner returns before reading the queue, so the overnight queue waits for the 09:36 scan (and for the next morning after 15:00 ET).
- 2026-12-16 Report subject counted a trade bought and sold in the same window as open (Wed 16 Dec report said "8 open" with 7 open); fixed with a test. Replay hardened: it now retries dropped connections (a first run lost 40% of its headlines to a DNS outage) and takes `--data-end`; it also saves its scored candidates.
