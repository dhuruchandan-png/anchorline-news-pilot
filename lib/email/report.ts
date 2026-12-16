import { formatInTimeZone } from "date-fns-tz";

export type RTrade = { symbol: string; qty: number; entry: number; weightPct: number; reason: string; headline: string; source: string; url: string; pnl: number | null; ret: number | null; exitNote: string | null; dueLabel: string; day: number; holdDays: number; pct: number | null };
export type RIn = {
  date: Date; equity: number; start: number; spyRet: number | null; version: number; ruleNote: string; breaches: number;
  sold: RTrade[]; bought: RTrade[]; stillOpen: RTrade[]; learning: string[]; tonight: string[]; completed: number; target: number; pace: string;
  read: number; aboutStock: number; queued: number; topReasons: [string, number][]; topRejected: { headline: string; code: string }[]; costYesterday: number; appUrl: string; first: boolean;
  /** A report for an earlier day that is being sent late: this line leads the mail and the subject says so. Everything counted is bounded to that day. */
  late?: string;
};
const sgn = (x: number, d = 2) => `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(d)}`;
const usd0 = (x: number) => `${x < 0 ? "−" : "+"}$${Math.abs(Math.round(x)).toLocaleString("en-US")}`;
const short = (t: string, n = 160) => (t.length > n ? t.slice(0, n - 1) + "…" : t);

/** "N open" = earlier trades still open + trades bought in this window and not already sold in it (a trade stopped out the day it was bought is not open). */
export function subject(r: RIn) {
  const day = formatInTimeZone(r.date, "Asia/Kolkata", "EEE d MMM");
  const quiet = !r.bought.length && !r.sold.length;
  return `Anchorline pilot · ${day} report · ${quiet ? "quiet day: no trades" : `${r.bought.length} bought, ${r.sold.length} sold`} · ${r.stillOpen.length + r.bought.filter((b) => !r.sold.some((s) => s.symbol === b.symbol && s.entry === b.entry)).length} open${r.late ? " · sent late" : ""}`;
}
/** Plain text. Reasons are the stored reasons, shortened: this function never invents a number. */
export function body(r: RIn) {
  const ret = (r.equity / r.start - 1) * 100, L: string[] = [];
  if (r.late) L.push(r.late, "");
  L.push(`Portfolio $${Math.round(r.equity).toLocaleString("en-US")} · ${sgn(ret)}% since $${r.start.toLocaleString("en-US")}${r.spyRet == null ? "" : ` · SPY ${sgn(r.spyRet)}% over the same period`}`);
  L.push(`Rules v${r.version} in force (${r.ruleNote}). ${r.breaches ? `${r.breaches} rule check failing, see the dashboard.` : "No rule breaks."}`, "");
  if (r.first) L.push("Pilot starts tonight. Sources followed: PR Newswire, SEC 8-K filings, Benzinga via Alpaca.", "");
  if (!r.bought.length && !r.sold.length) {
    L.push(`Nothing bought or sold since the last report. Read ${r.read} items; ${r.aboutStock} were about a tradable stock; ${r.queued ? `${r.queued} passed every check and wait for the open` : "none passed"}.`);
    if (r.topReasons.length) L.push(`Top reasons: ${r.topReasons.slice(0, 3).map(([k, n]) => `${k} (${n})`).join(", ")}.`);
    r.topRejected.slice(0, 3).forEach((x) => L.push(`• ${short(x.headline, 100)} → ${x.code}`));
    L.push("");
  }
  if (r.sold.length) { L.push("SOLD since last report"); r.sold.forEach((t) => L.push(`• ${t.symbol}  ${usd0(t.pnl ?? 0)} (${sgn(t.ret ?? 0, 1)}%)  ${t.exitNote}. News: ${short(t.headline, 90)} (${t.source}) ${t.url}`)); L.push(""); }
  if (r.bought.length) { L.push("BOUGHT since last report"); r.bought.forEach((t) => L.push(`• ${t.symbol}  ${t.qty} @ $${t.entry.toFixed(2)} (${t.weightPct.toFixed(1)}%)  ${short(t.reason)} ${t.url} Sell by ${t.dueLabel}.`)); L.push(""); }
  if (r.stillOpen.length) { L.push("EARLIER TRADES STILL OPEN"); r.stillOpen.forEach((t) => L.push(`• ${t.symbol}  ${t.pct == null ? "" : sgn(t.pct, 1) + "%"}  day ${t.day} of ${t.holdDays} · sell by ${t.dueLabel} at the latest`)); L.push(""); }
  if (r.learning.length) { L.push("LEARNING", ...r.learning.map((x) => `• ${x}`), ""); }
  L.push(r.late ? "PACE" : "TONIGHT", ...(r.late ? [] : r.tonight.length ? r.tonight.map((x) => `• ${x}`) : ["• No candidates queued yet."]), `• Completed trades ${r.completed} of ${r.target} · ${r.pace}`, "");
  L.push(`Cost yesterday $${r.costYesterday.toFixed(2)} (AI calls). Every trade, reason and link: ${r.appUrl}/karthik`);
  return L.join("\n");
}
