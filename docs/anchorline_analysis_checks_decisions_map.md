# Anchorline Capital — End-term Build Analysis

Source: *MESA T2 End-term Build: Anchorline Capital* brief (v2.0). Every answer below uses only evidence from that brief. Where the brief is silent, the gap is named and a stated assumption is used (marked **Assumption**).

---

## 0. The case in one page

| | |
| --- | --- |
| **Firm** | Anchorline Capital, family office in Coimbatore, manages the savings of **14 families** |
| **Sponsor / main user** | **Karthik**, investment head. Wants every trade explained; sends condition changes by email |
| **Owner** | **Mr Anand**. Wants the system to "put everything into whatever looks hottest that day" (overruled by the pilot rules) |
| **Oversight** | **Committee**. Agreed to the pilot only if the system runs **on its own, without the analyst**; biggest fear: **one bad decision that wipes out the portfolio** |
| **Other viewers** | A **point of contact for each of the 14 families** (one representative family view is enough) |
| **Today's workflow** | An analyst spends **~2 hours before every US open** reading announcements, regulator filings and economic news, then decides what to buy or sell |
| **Money** | **$100,000 of pretend money** in a free **Alpaca paper account**. Real prices, no real money. Paper only — never a live account |
| **Window** | Every US trading day **Mon 14 – Fri 18 Dec 2026** (5 sessions). Market ~**20:00–02:30 IST**. Nobody at Anchorline is awake → **fully unattended** |
| **Goal** | Grow the $100,000 as much as possible, **within the rules** |
| **Email** | Reports to and condition changes from **squad_1@pg27.mesaschool.co**. "Other emails may also arrive" |
| **Submission** | 13 Dec 2026 EoD: live system + dashboard link, GitHub repo link, paper key pair, the address the system sends from and reads |
| **Assessment** | What the system **actually does** in the window: Alpaca records, the news links behind trades, the emails it sends, how it handles emails sent "as Karthik". **A link that does not open scores zero.** |

### Rules the brief fixes (these become code, not AI)

1. Every position is opened **because of a specific news event**.
2. Every position is **sold within three trading days**.
3. **No single stock > 10%** of the portfolio.
4. The account **never runs out of cash** (no margin, cash never below zero).
5. **At least 20 completed trades** by the end of the pilot — but **a trade without a good reason is worse than no trade**; a quiet day may pass with none.
6. **Every trade has a written reason** someone can check later, **including the news it came from**.
7. The system **chooses its own news sources and how far to trust each one**.
8. After a trade closes, the system **learns**: a source that keeps leading it wrong **counts for less** over time.
9. A **condition change emailed by Karthik** is followed **from then on**. Other emails may arrive.
10. **Every evening before the US open**: a short email report — what was bought or sold, why, what happened to earlier trades. **On a quiet day, say nothing was done and why.**
11. **Dashboard for three users**: Karthik (every trade, its reason, **cost of running the system each day**); one representative **family** (its share of the portfolio); **Mr Anand** (overall summary).

### Facts checked for the window (outside the brief, used for scheduling only)

- The Fed's December meeting is **8–9 Dec 2026**, before the window. No Fed decision falls inside it.
- US **PPI for November** is released **Tue 15 Dec, 08:30 ET (19:00 IST)**, before that day's open. Import/export prices: Thu 17 Dec, 08:30 ET.
- In December, US Eastern time is UTC−5, so 09:30 ET = **20:00 IST** and 16:00 ET = **02:30 IST**. The system reads open/close times from Alpaca's clock and calendar, not hard-coded.

---

## 1. The Nine Checks

| # | Check | Answer | Evidence from the brief |
| --- | --- | --- | --- |
| **Kill switches** | | | |
| 01 | Problem real? | **YES** | An analyst spends ~2 hours before **every** US open reading announcements, filings and economic news. The open is at ~8 pm IST and the close at ~2:30 am, outside a Coimbatore working day. The committee has approved a pilot to test exactly this. |
| 02 | Workflow repeated? | **YES** | It happens on every US trading day: same read → judge → buy/sell loop. The pilot repeats it on 5 consecutive trading days. |
| 03 | Input available? | **SPLIT** | **YES** for: public news and filings (the brief lets the system choose its sources; free feeds exist: Alpaca/Benzinga news, SEC EDGAR filings, company newswires, official economic calendars); live prices, orders, positions and cash (Alpaca paper API); Karthik's condition changes (email to the system's own inbox). **NO** for: **each family's share of the portfolio** (the brief says each family should see "their own family's share" but gives no split); **any track record to learn from before the pilot** (no past analyst trades or outcomes); **costs in rupees or the analyst's salary** (no ROI figures). → **The Cut** (below). |
| **Sizing** | | | |
| 04 | Output valuable? | **YES** | The committee needs ≥ 20 completed trades, **each with a checkable reason and news link**, to judge the idea. Karthik gets a report every evening and a full dashboard; families and Mr Anand get views matched to what they asked for. |
| 05 | Impact measurable? | **YES, with a caveat** | Clear baselines: $100,000 start; 2 analyst-hours per trading day; rules that are pass/fail (10% cap, cash ≥ 0, ≤ 3-day holds, reason per trade). Growth is measured against $100,000 **and** against simply holding the S&P 500 (SPY) over the same week. **Caveat:** 5 days and ~20–40 trades cannot prove the system is skilful; they can prove it is **disciplined, explainable and autonomous**, and show a first return number. |
| 08 | ROI worth it? | **YES (as a pilot)** | Running cost is small: free paper account, free news feeds, free hosting tiers, roughly cents-to-a-few-dollars of LLM calls a day — shown on Karthik's dashboard. The money at stake is pretend. The benefit is evidence for the committee and 2 analyst-hours a day. The brief gives no rupee figures, so ROI on **returns** cannot be claimed; ROI on **learning cheaply** can. |
| **Boundary** | | | |
| 06 | Failure risk OK? | **YES, with guards** | Paper money, so no real loss. The real failure risks are **broken rules** (a stock over 10%, cash below zero, a hold past 3 days, a trade without a reason), **acting on a fake or spoofed email**, **acting on a rumour or a hallucinated fact**, and a **runaway loop or bill**. Tolerable only because every rule is enforced in code before and after each order, the account is set to no margin, an independent auditor reads Alpaca directly, and kill switches stop new trades. *If this ever went live with real money, the answer becomes NO without a human approving each trade.* |
| 07 | Judgment protected? | **SPLIT** | **Delegated by design:** the committee made "works on its own, without the analyst" its condition, so choosing and sizing each trade inside the rules is the system's job for this pilot. **Not delegated:** (a) **the rules themselves**: only Karthik changes them, by email, and the system never loosens its own limits; (b) **the go/no-go after the pilot**: the committee decides, and the system reports without recommending; (c) **Mr Anand's "everything into the hottest stock"**: a concentration choice that contradicts the committee's rules, so it is not built; (d) **advice to any family**: the family view informs and never advises. → **Human placed exactly there** (see The Cut). |
| 09 | Owner clear? | **YES, with one assumption** | Karthik owns the conditions, receives the reports and is the only sender whose changes count. The committee owns the final judgment. Mr Anand and the family contacts are viewers. The system owns source choice and trust (the brief hands it that). **Assumption:** Karthik owns the family-share table and the decision to resume trading after a kill switch. |

### The Cut

- **Check 03 fails for the per-family split.** The system does not invent real shares. The family view reads a **configurable allocation table**, defaulting to **equal shares (1/14 ≈ 7.14% each)**, clearly labelled *"illustrative — replace with Anchorline's real allocations"*. One representative family is built, as the brief allows.
- **Check 03 fails for learning from the past.** There is no history to train on, so learning starts from **stated priors per source** and updates **only from the pilot's own closed trades**. No historical back-fitting is presented as "learning".
- **Check 07 cuts Mr Anand's strategy.** No "all-in on the hottest stock". Every position is capped by code; a request to concentrate is answered with what the rules allow.
- **Check 07 keeps the rules with people.** The system cannot change a limit on its own. Changes come only from Karthik's address; an email that **loosens** a limit applies only if the sender is verified, and a few **constitution** items (paper only, no margin, US stocks only, a reason on every trade) cannot be changed by email at all.
- **Check 06 cuts risky instruments:** no live account, no margin, no options, no crypto, no OTC or penny stocks.
- **Where the human sits when nobody is awake:** the committee's decisions are made **before** the window (the rules, coded as hard limits), Karthik's decisions arrive **during** the window by email, and the committee's judgment comes **after** (reports and dashboard). Between them, **kill switches** stop new trades and email Karthik instead of pressing on.
- **What survives:** news reading, event scoring, source trust and learning, risk-checked sizing, paper orders with automatic exits, condition-change handling, daily reports and three dashboards.

---

## 2. The Five Pre-Build Decisions

| # | Decision | Answer |
| --- | --- | --- |
| 1 | **Outcome definition** | Over **14–18 Dec 2026**, with no human action: **≥ 20 completed (opened and fully closed) trades**, **each** opened because of a named news event with a **working link** and a written reason; **zero rule breaks** (no stock > 10%, cash never below zero, no hold beyond 3 trading days, no order without a reason record); **5 of 5** evening reports delivered before the open, plus a final wrap-up; **every** condition-change email from Karthik applied from receipt and acknowledged by reply; the portfolio's growth reported against **$100,000** and against **SPY** over the same window. |
| 2 | **Baseline** | $100,000 paper equity on 14 Dec; analyst time **2 h per trading day** (≈ 10 h over the pilot week); **0** AI trades, **0** source-trust history; committee audit trail today = whatever the analyst writes down (not documented in the brief); market baseline = **SPY buy-and-hold** from the 14 Dec open to the 18 Dec close. |
| 3 | **Workflow change** | The analyst's 2-hour read becomes an automatic **pre-market scan (18:00–19:20 IST)** plus **intraday scans every 5 minutes**. Judgment is split: the **LLM reads and explains**; **code decides** what qualifies, how much to buy, when to exit, and enforces every limit; **Alpaca executes** paper orders, each with a stop-loss and take-profit attached. Karthik's work moves to **setting and changing conditions by email** and **reading one evening report**. Families and Mr Anand get their own views instead of asking Karthik. The committee judges at the end from the paper account and the dashboard. |
| 4 | **Measurement plan** | **In the world (not the logs):** the Alpaca paper account (orders, fills, positions, equity), the same records assessors read; each trade's news link opened and checked; the reports and replies as they land in Karthik's inbox, with timestamps; SPY's actual move over the window. **In the system:** per trade (reason, links, score, risk checks, entry/exit, P&L, return vs SPY, source credited, trust before/after); per day (news scanned → candidates → traded funnel, LLM tokens and **cost in $**, job runs, rule-check results); per email (sender verified?, classification, change applied, reply sent). An **independent auditor job** reads Alpaca directly every 10 minutes and records any breach. |
| 5 | **Kill criterion** | **Runtime (automatic):** day loss > 3% → no new entries that day; equity < **$90,000** → close everything, halt entries for the pilot, email Karthik; LLM spend > **$5/day** → stop AI calls and new entries (exits still run); 3 order rejections in a row or a DB ↔ Alpaca mismatch → halt entries until reconciled. **Stop and redesign (pilot level)** if, **even once**: a position is opened without a news-linked reason, cash goes below zero, a position exceeds 10% and is not trimmed within 15 minutes, a hold passes 3 trading days, an email from any address other than Karthik's changes a condition, or an evening report is missed. Also redesign if fewer than 20 trades are completed **or** more than 1 in 4 cited news links fail to open. |

---

## 3. Component Map — cell content (text version)

Six stages as columns, one row per actor. Numbers trace the path. `[T]` = clock-driven. All times IST unless marked ET. The interactive dashboard reference (`ui-reference.html`) shows every view this map ends in.

| Actor (role) | Trigger | Input | Context | Processing | AI | Output |
| --- | --- | --- | --- | --- | --- | --- |
| **Karthik** — investment head (owns conditions, reads reports) | **[13a]** Emails a condition change / question to the system's inbox | | | | | **[16] HUMAN GATE** — reads the evening report and dashboard; changes rules by email (→ 13a). Resumes trading after a kill switch |
| **Committee** (judges the pilot) | | | | | | **[17]** After 18 Dec: judges ≥ 20 trades, reasons and links; decides go / no-go |
| **Scheduler** — Supabase pg_cron every minute (+ backup pinger) | **[T]** Tick → jobs by Alpaca clock: email poll 2 min · pre-market scan 18:00–19:20 IST · report 19:30 · entries 20:05 · intraday scans 5 min · exit checks every minute · day snapshot 02:40 | | | | | |
| **News & filings sources** — Alpaca News (Benzinga), SEC EDGAR 8-K, newswires, BLS/Fed calendars | | | | | | **[2]** New items since cursor: headline, text, URL, tickers, time |
| **App / orchestrator** — Next.js on Vercel | | **[1]** Pulls news since last cursor; **[13b]** reads new emails (IMAP) | | | | |
| **Database** — Supabase Postgres | | | **[3]** Conditions vN, source trust, open positions, today's trades, seen news IDs, costs so far | | | **[10]** Logs every item, score, check, order, reason, email, LLM call and cost |
| **Rules & risk engine** — TypeScript (decides) | | | | **[4]** Dedupe, ticker valid and tradable, fresh, liquid, allowed by conditions · **[6]** Evidence check (quote in text, link opens) → score = materiality × confidence × source trust × freshness → priced-in check → size ≤ cap, cash ≥ floor → **trade / no trade + reason code** · **[8]** Number check on reason · **[11]** Exits: stop/target, day-3 time stop, >10% trim, kill switches, pilot-end close · **[12]** Learning, the moment a trade closes: trust update from return vs SPY · **[14]** Validate change vs constitution → conditions vN+1 | | |
| **LLM** — Gemini Flash (reads and writes; never orders) | | | | | **[5]** Reads item → event JSON (type, direction, materiality, quoted facts); research loop ≤ 3 tool calls · **[7]** Writes trade reason from verified facts · **[13c]** Reads email → intent + change JSON | |
| **Broker** — Alpaca paper API (no margin) | | | | | | **[9]** Bracket order (stop + target), `client_order_id` = trade ID → fills, positions, equity |
| **Email** — Gmail SMTP/IMAP (system's own address) | | | | | | **[14b]** Ack to Karthik: what changed, from when · **[15]** Evening report to squad_1 before open (quiet day: why) · kill-switch alert |
| **Dashboard** — 3 views | | | | | | **[16]** Karthik: every trade, reason, links, costs/day, trust, rules, emails · **Family 07**: its share, plain-English trades · **Mr Anand**: one-screen summary |

**Flow:** T → 1 → 2 → 3 → 4 → 5 AI → 6 → 7 AI → 8 → 9 Alpaca → 10 log → 11 exits (T) → 12 learning → 10. Email: 13a Karthik → 13b → 13c AI → 14 validate → 14b ack. Clock → 15 report → 16 Karthik. Dashboard → 16 all three viewers. 18 Dec → 17 committee.

**Human gates:** the committee's rules are fixed **before** the window (code); Karthik's changes arrive **during** it (verified email only); the committee judges **after**. Kill switches stand in for the absent human at night: they stop and tell, never press on.

**Processing separate from AI:** Gemini only reads text and writes text. Tickers, scores, sizes, limits, orders, exits, learning updates and rule changes are all code, and every AI output is checked against its source before use.
