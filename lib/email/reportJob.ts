import { formatInTimeZone } from "date-fns-tz";
import { getLivePilot } from "../live";
import { NOT_ABOUT_A_STOCK } from "../pilot";
import { PILOT, type Db } from "../pipeline/common";
import { etDate, tradingDayNumber } from "../time";
import { body, subject, type RIn, type RTrade } from "./report";
import { reportRecipients, sendMail } from "./send";

const toR = (r: Record<string, unknown>, now: Date, hold: number): RTrade => ({
  symbol: String(r.symbol), qty: Number(r.qty), entry: Number(r.entry_avg_price ?? r.entry_limit), weightPct: Number(r.weight_target_pct ?? 0), reason: String(r.reason_text ?? ""), headline: String(r.headline ?? ""), source: String(r.primary_source_key ?? ""), url: String(r.url ?? ""),
  pnl: r.pnl_usd == null ? null : Number(r.pnl_usd), ret: r.return_pct == null ? null : Number(r.return_pct), exitNote: r.exit_reason_text ? String(r.exit_reason_text) : null,
  dueLabel: r.exit_due_at ? formatInTimeZone(new Date(r.exit_due_at as string), "America/New_York", "EEE d MMM") : "n/a", day: r.entry_filled_at ? tradingDayNumber(etDate(new Date(r.entry_filled_at as string)), etDate(now)) : 1, holdDays: hold, pct: r.last_price && r.entry_avg_price ? (Number(r.last_price) / Number(r.entry_avg_price) - 1) * 100 : null,
});

/** Evening report (or the final report). Exactly once per date: the outbox's unique index makes a second call a no-op. */
export async function buildAndSendReport(db: Db, now = new Date(), kind: "report" | "final_report" = "report", opts: { late?: string; preview?: boolean } = {}) {
  const p = await getLivePilot(opts.late ? new Date() : now), { start } = PILOT(); // a late report shows the current state, but counts only what happened up to `now`
  const last = (await db`select sent_at from emails_out where kind in ('report','final_report') and sent_at is not null and subject not like '%sent late%' order by sent_at desc limit 1`)[0];
  const since = last?.sent_at ? new Date(last.sent_at as string) : new Date(`${start}T00:00:00-05:00`);
  const rows = await db`select t.*, n.headline, n.url from trades t left join news_items n on n.id = t.news_id where t.mode='live' and t.status in ('open','closed')`;
  const hold = Number((await db`select "values"->>'max_hold_trading_days' h from conditions order by version desc limit 1`)[0].h);
  const bought = rows.filter((r) => r.entry_filled_at && new Date(r.entry_filled_at as string) > since && new Date(r.entry_filled_at as string) <= now).map((r) => toR(r, now, hold));
  const sold = rows.filter((r) => r.exit_filled_at && new Date(r.exit_filled_at as string) > since && new Date(r.exit_filled_at as string) <= now).map((r) => toR(r, now, hold));
  const stillOpen = rows.filter((r) => r.status === "open" && !(r.entry_filled_at && new Date(r.entry_filled_at as string) > since)).map((r) => toR(r, now, hold));
  const verdicts = await db`select verdict_code, count(*)::int n from news_assessments where created_at > ${since.toISOString()} and created_at <= ${now.toISOString()} group by 1 order by 2 desc`;
  const top = await db`select i.headline, a.verdict_code from news_assessments a join news_items i on i.id=a.news_id where a.created_at > ${since.toISOString()} and a.created_at <= ${now.toISOString()} and a.score is not null and a.verdict_code not in ('TRADED','PASSED_GUARDS') order by a.score desc limit 3`;
  const learn = p.learn.slice(0, 3).map((u) => `${u.srcShort} trust ${u.before.toFixed(2)} → ${u.after.toFixed(2)} (${u.ticker} ${u.excess > 0 ? "beat" : "trailed"} SPY)`);
  const cost = (await db`select coalesce(sum(cost_usd),0)::float s from llm_calls where created_at > ${new Date(now.getTime() - 864e5).toISOString()} and created_at <= ${now.toISOString()}`)[0].s as number;
  const spyRet = !opts.late && p.spy.length ? (p.spy[p.spy.length - 1] / p.START - 1) * 100 : null;
  const r: RIn = { date: now, equity: p.EQUITY, start: p.START, spyRet, version: p.conditionsVersion, ruleNote: p.lastChange, breaches: p.breaches, sold, bought, stillOpen, learning: learn,
    tonight: (await db`select ticker, guarded->>'one_line_summary' s from news_assessments where verdict_code='PASSED_GUARDS' order by score desc limit 3`).map((x) => `${x.ticker}: ${x.s}`),
    completed: p.trades.filter((t) => !t.open).length, target: 20, pace: p.pace.state === "behind" ? "behind pace" : p.pace.state === "onpace" ? "on pace" : "pilot starts Mon 14 Dec",
    read: verdicts.reduce((s, v) => s + Number(v.n), 0), aboutStock: verdicts.filter((v) => ![...NOT_ABOUT_A_STOCK, "MACRO_CONTEXT"].includes(String(v.verdict_code))).reduce((s, v) => s + Number(v.n), 0), queued: Number(verdicts.find((v) => v.verdict_code === "PASSED_GUARDS")?.n ?? 0), topReasons: verdicts.filter((v) => !["NOT_RELEVANT", "TRADED", "PASSED_GUARDS", "MACRO_CONTEXT"].includes(String(v.verdict_code))).map((v): [string, number] => [String(v.verdict_code).toLowerCase().replace(/_/g, " "), Number(v.n)]),
    topRejected: top.map((x) => ({ headline: String(x.headline), code: String(x.verdict_code) })), costYesterday: cost, appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "https://anchorline-news-pilot-project-81d9.vercel.app", first: !opts.late && etDate(now) <= start, late: opts.late };
  const extra = ((await db`select "values"->'report'->'recipients' r from conditions order by version desc limit 1`)[0].r ?? []) as string[];
  if (opts.preview) return { subject: subject(r), to: reportRecipients(extra), text: body(r) };
  return sendMail(db, { kind, to: reportRecipients(extra), subject: subject(r), text: body(r), reportDate: etDate(now) });
}
