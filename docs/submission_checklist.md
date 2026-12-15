# Submission checklist (as of Wed 16 Dec 2026, 03:05 IST, pilot day 2 of 5)

No secrets in this file. Keys live in `.env.local` and Vercel only.

## What to submit
| Item | Value |
| --- | --- |
| Live link | https://anchorline-news-pilot.vercel.app (opens on the cover with no login; also https://anchorline-news-pilot-project-81d9.vercel.app) |
| GitHub | https://github.com/dhuruchandan-png/anchorline-news-pilot (public) |
| Paper key pair | Key ID and secret from `.env.local` (`ALPACA_KEY_ID`, `ALPACA_SECRET_KEY`). Paste them yourself; they are not stored here |
| System email address | The Gmail mailbox connected by OAuth (the one the evening report is sent from) |

Open the live link in a private window on your phone and on a laptop right before you submit. "A link that does not open scores zero."

## Checked and passing now
- `tsc`, `eslint`, 271 unit and property tests, `next build`: all clean at commit `fb4cc30`.
- Every page and API route returns 200 (about 0.4 to 1.3 s); an unknown id returns a clean 404, never an HTML error.
- Every Alpaca `client_order_id` opens its trade page, including the random stop and target leg ids.
- 8 trades, 7 open and 1 closed (RTX stopped out, trust update recorded); equity $99,425 (-0.58%) against SPY -1.62%; no position above 5%; cash 78%; auditor 0 breaches; no kill switch.
- Evening report for 15 Dec sent to squad_1@pg27.mesaschool.co at 19:30 IST.
- Email poll: 15 of 15 runs ok in the last 30 minutes. Scheduler chain healthy.

## What happens next (IST = ET + 10:30)
| When | What | Status |
| --- | --- | --- |
| Wed 16 Dec 19:30 IST | Evening report (day 2) | Will run on its own |
| Wed 16 Dec 20:00 IST | US open; entries from 20:05 IST (09:35 ET) | First live run of the scan lock and the 40 s entry budget |
| Fri 18 Dec 02:20 IST (Thu 15:50 ET) | Forced sale of Tuesday's trades (day 3) | First live run of the time exit |
| Sat 19 Dec 02:15 IST (Fri 15:45 ET) | Flatten everything | Never run live |
| Sat 19 Dec 03:00 IST (Fri 16:30 ET) | Final report | Never run live |

## Not proven live, be ready to say so
- **Karthik's condition-change email.** Tested on rehearsal mail only; the inbox is empty and conditions are still version 1. If the graders' mail comes from the same Google domain, check that its sender shows as verified on the Rules & emails tab.
- **Time exit, news exit, drift trim, flatten and final report** have unit tests but no live run yet.
- **Twenty completed trades is not guaranteed.** 1 is complete now. Trades open on day 1 close by Thursday 15:50 ET, and entries are capped at 8 a day.
- **Two news sources only** (PR Newswire, Alpaca news). SEC 8-K is off because the SEC refuses requests without a contact email.
- **Job table history** still shows four old errors from 15 Dec (two premarket scans that timed out, one overlapping scan, one network failure), already fixed, and two stale "running" email-poll rows. They are history, not current failures.
- Vercel, Neon, Alpaca and Gemini have each stalled for tens of seconds at least once. The dashboard now falls back to its last good data instead of hanging, but a provider outage can still delay a trade.

## After the pilot
Rotate the Alpaca keys and the Google client secret. Delete the unused `SEC_USER_AGENT` variable in Vercel.
