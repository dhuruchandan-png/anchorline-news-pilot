// One JSON-safe shape for the whole dashboard. lib/demo.ts and lib/live.ts both produce it.
export type Check = { label: string; ok: boolean };
export type Trade = {
  id: string; ticker: string; company: string; event: string; etype: string; src: string;
  status: "open" | "closed"; open: boolean; qty: number; px: number; cur: number; pnl: number; pct: number; spy: number; excess: number; weight: number;
  entryTs: number; entryT: string; entryET: string; exitT: string | null; exitET: string | null; xpx: number | null; exitNote: string;
  entryLimit: number; stop: number; target: number; entryMaxPct: number; conditionsVersion: number;
  mat: number; conf: number; fresh: number; gap: number | null; trust: number; trustBefore: number | null; trustAfter: number | null; score: number;
  url: string; linkOk: boolean; linkNote: string; pub: string; quote: string; reason: string; reasonSource: string;
  checks: Check[]; entryIdx: number; exitIdx: number | null;
  /** Every order Alpaca holds for this trade, as stored (client_order_id is what you search for at Alpaca). */
  orders?: { cid: string; kind: string; status: string; qty: number; avg: number | null; at: string }[];
};
export type SourceRow = { k: string; name: string; short: string; prior: number; why: string; trust: number; right: number; wrong: number; hist: number[] };
export type LearnRow = { id: string; ticker: string; exitT: string; srcShort: string; before: number; after: number; excess: number };
export type NewsRow = [time: string, headline: string, src: string, kind: "traded" | "queued" | "rejected" | "context", code: string];
/** Verdicts that stop a headline before each funnel stage. One list, used by the funnel count and by the headlines listed under it, so the two cannot drift apart. */
export const NOT_ABOUT_A_STOCK = ["NOT_RELEVANT", "TICKER_UNVERIFIED", "AI_UNAVAILABLE"];
export const NOT_SPECIFIC_OR_MATERIAL = [...NOT_ABOUT_A_STOCK, "LOW_MATERIALITY", "NO_SPECIFIC_EVENT", "NOT_SINGLE_STOCK"];
/** Verdicts the entry planner writes after the score check, so the item had reached the threshold; an allow-list, so an unknown code never counts as passing. */
export const REACHED_THRESHOLD = ["TRADED", "PLANNED", "ORDER_REJECTED", "ALREADY_HELD", "REENTRY_BLOCKED", "PRICED_IN", "PRICE_TOO_LOW", "SIZE_TOO_SMALL", "KILL_SWITCH", "CAP_EXCEEDED", "CASH_FLOOR", "DAILY_LIMIT", "MAX_OPEN_POSITIONS", "ILLIQUID", "TRADING_PAUSED", "OUTSIDE_ENTRY_WINDOW"];
export const PASSED_RISK = ["TRADED", "PLANNED", "ORDER_REJECTED"];
/** The six funnel counts from the number of headlines per final verdict (each headline ends with exactly one) and the number of trades Alpaca filled. */
export function funnelFrom(counts: Record<string, number>, filled: number): [string, number][] {
  const sum = (keep: (c: string) => boolean) => Object.entries(counts).reduce((a, [c, n]) => a + (keep(c) ? n : 0), 0);
  return [["News items read", sum(() => true)], ["About a tradable US stock", sum((c) => !NOT_ABOUT_A_STOCK.includes(c))], ["Specific, material event", sum((c) => !NOT_SPECIFIC_OR_MATERIAL.includes(c))],
    ["Score ≥ threshold", sum((c) => REACHED_THRESHOLD.includes(c))], ["Passed every risk check", sum((c) => PASSED_RISK.includes(c))], ["Filled at Alpaca", filled]];
}
export type CostRow = { d: string; news: number; reason: number; email: number };
export type InboxRow = { t: string; from: string; check: "ok" | "warn" | "bad" | "none"; as: string; did: string; body: string; reply: string };
export type ReportRow = { d: string; t: string; x: string; body: string };
export type JobRow = [job: string, schedule: string, last: string, took: string, result: string, note: string];
export type CondRow = [label: string, value: string, changedTo?: string];
export type Family = { slug: string; name: string; share: number; illustrative: boolean };

export type Pilot = {
  mode: "demo" | "live"; delayed: boolean; asOf: string;
  phase: "before" | "during" | "after";
  START: number; EQUITY: number; CASH: number; CAP: number; conditionsVersion: number; conditionsSince: string; lastChange: string;
  dayStartEquity: number; dayStartLabel: string; todayBought: number; todaySold: number;
  trades: Trade[]; sources: SourceRow[]; learn: LearnRow[];
  labels: string[]; eq: number[]; spy: number[]; todayFrom: number; ticks: [number, string][]; todayTicks: [number, string][];
  trustLabels: string[]; trustTicks: [number, string][];
  cost: CostRow[]; budget: { perDay: number; todayUsd: number; totalUsd: number; calls: number; tokens: string; infraPerDay: number };
  funnel: [string, number][]; news: NewsRow[]; newsTotal: number; why: [string, number][]; inbox: InboxRow[]; reports: ReportRow[]; jobs: JobRow[];
  conds: CondRow[]; consti: string[]; versions: [string, string][]; activity: [string, string][]; audit: [string, "ok" | "warnc" | "bad"][];
  families: Family[]; kill: { active: boolean; types: string[] }; breaches: number;
  pace: { state: "notstarted" | "onpace" | "behind"; expected: number; note: string };
};

export const CONSTITUTION_CHIPS = ["Paper account only (refuses to start on a live URL)", "No margin: Alpaca multiplier 1, cash never below 0", "US-listed stocks only: no options, crypto or OTC", "Every entry needs a news item with a working link and a written reason", "Max per stock can never exceed 25%; cash floor never below 2%", "AI spend hard stop $5/day"];
export const JOB_SCHEDULE: Record<string, string> = { tick: "every minute", "email-poll": "every 2 min", "news-ingest": "every 5 min, market hours", "premarket-plan": "18:00–19:20 IST", "evening-report": "19:30 IST daily", "open-entries": "20:05 IST", "intraday-scan": "every 5 min, market hours", "exit-monitor": "every 1 min, market hours", flatten: "Fri 18 Dec 02:15 IST", auditor: "every 10 min", "eod-snapshot": "02:40 IST", "link-check": "03:00 IST", "final-report": "Sat 19 Dec 03:00 IST" };
export const srcNameOf = (p: Pilot, k: string) => p.sources.find((s) => s.k === k)?.name ?? k;
export const derive = (p: Pilot) => {
  const closed = p.trades.filter((t) => !t.open), openT = p.trades.filter((t) => t.open);
  return { closed, openT, realised: closed.reduce((a, t) => a + t.pnl, 0), unreal: openT.reduce((a, t) => a + t.pnl, 0), wins: closed.filter((t) => t.excess > 0).length };
};

/** Alpaca client_order_ids carry a suffix (-E entry, -X time exit, -F flatten, -N news exit, -T1, -OCO); the trade id is what is left. */
export const tradeIdOf = (clientOrderId: string) => clientOrderId.replace(/-(E|X|F|N|T1|OCO)$/, "");
/** A trade by its id or by any of its Alpaca client_order_ids: ours end in -E / -X, but the stop and target legs of a bracket carry random ids Alpaca makes up, which are matched against the stored orders. */
export const findTrade = (trades: Trade[], key: string) => {
  const k = key.trim(), id = tradeIdOf(k);
  return trades.find((t) => t.id === id) ?? trades.find((t) => t.orders?.some((o) => o.cid.toLowerCase() === k.toLowerCase()));
};
/** Reason code → the plain label the dashboard shows (shared so a click on a label can filter the news list). */
export const WHY_LABEL: Record<string, string> = { PRICED_IN: "Priced in (moved > 12% before entry)", NO_SPECIFIC_EVENT: "No specific event", LOW_MATERIALITY: "Low materiality", RUMOUR_UNCONFIRMED: "Rumour, unconfirmed", STALE_REHASH: "Old news repeated", EVIDENCE_NOT_FOUND: "Quote not found in the text", LINK_BROKEN: "News link did not open", INSUFFICIENT_AT_CAP: "Could not verify in 3 look-ups", BELOW_THRESHOLD: "Below the score threshold", SOURCE_MUTED: "Source muted, no corroboration", BEARISH_NO_POSITION: "Bearish (long-only)", ILLIQUID: "Illiquid / under $5", PRICE_TOO_LOW: "Illiquid / under $5", ALREADY_HELD: "Already held / daily limit", DAILY_LIMIT: "Already held / daily limit", REENTRY_BLOCKED: "Already held / daily limit", CAP_EXCEEDED: "Risk check failed (cap or cash)", CASH_FLOOR: "Risk check failed (cap or cash)", NOT_SINGLE_STOCK: "Not about one stock", AI_UNAVAILABLE: "AI unavailable (failed closed)" };
export const whyOf = (code: string) => WHY_LABEL[code] ?? code;
