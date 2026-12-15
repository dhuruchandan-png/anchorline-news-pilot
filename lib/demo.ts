import * as D from "./data";
import { CONSTITUTION_CHIPS, type Pilot, type Trade } from "./pilot";
import { trust as trustOf } from "./engine/learning";
import { pct, usd } from "./fmt";

const reasonText = (t: (typeof D.trades)[number]) => {
  const stop = (t.px * (1 - t.stopPct / 100)).toFixed(2), tgt = (t.px * (1 + t.tgtPct / 100)).toFixed(2);
  return `Bought ${t.qty} ${t.ticker} at $${t.px.toFixed(2)} (${t.weight.toFixed(1)}% of the portfolio) because ${t.company} reported: ${t.event} (${D.srcName(t.src)}, ${t.pub}). This is a specific, company-level event rated ${t.mat}/5 for materiality. Before entry the stock had moved ${t.gap}% from the previous close, below the 12% "already priced in" limit. Exit plan: stop $${stop}, target $${tgt}, and sell by the close of the third trading day at the latest.`;
};
const CHECKS = ["Specific news event, quote found in text", "News link opens (HTTP 200)", "Ticker valid, tradable, not OTC, price ≥ $5", "Avg daily $ volume ≥ $20M", "Size within the entry max", "Cash after order ≥ 5% floor, no margin", "Open positions ≤ 12, new trades today ≤ 8", "Not already held, not excluded by rules", "Reason passes the number check"];

export function demoPilot(): Pilot {
  const { START, EQUITY, CASH, CAP } = D;
  const trades: Trade[] = D.trades.map((t) => ({
    id: t.id, ticker: t.ticker, company: t.company, event: t.event, etype: t.etype, src: t.src, status: t.status, open: t.open, qty: t.qty, px: t.px, cur: t.cur, pnl: t.pnl, pct: t.pct, spy: t.spy, excess: t.excess, weight: t.weight,
    entryTs: t.d * 100 + t.s, entryT: t.entryT, entryET: t.entryET, exitT: t.exitT, exitET: t.exitET, xpx: t.xpx, exitNote: t.exitNote,
    entryLimit: +(t.px * 1.003).toFixed(2), stop: +(t.px * (1 - t.stopPct / 100)).toFixed(2), target: +(t.px * (1 + t.tgtPct / 100)).toFixed(2), entryMaxPct: t.d >= 1 ? 6.5 : 8.5, conditionsVersion: t.d >= 1 ? 2 : 1,
    mat: t.mat, conf: t.conf, fresh: t.fresh, gap: t.gap, trust: t.trust, trustBefore: t.open ? null : t.trustBefore, trustAfter: t.open ? null : t.trustAfter, score: t.score,
    url: t.url, linkOk: true, linkNote: "opens ✓", pub: t.pub, quote: t.event, reason: reasonText(t), reasonSource: "llm", checks: CHECKS.map((label) => ({ label, ok: true })),
    entryIdx: t.d * D.STEPS_PER_DAY + t.s, exitIdx: t.open ? null : t.xd! * D.STEPS_PER_DAY + t.xs!,
  }));
  const spyRet = (D.spy[D.N - 1] / START - 1) * 100;
  const maxW = Math.max(...D.openT.map((t) => (t.cur * t.qty) / EQUITY * 100));
  const tot = D.COST.reduce((a, c) => a + c.news + c.reason + c.email, 0);
  const report = `Subject: Anchorline pilot · Wed 16 Dec report · 5 sold, 4 bought · 3 open

Portfolio ${usd(Math.round(EQUITY))} · ${pct((EQUITY / START - 1) * 100)} since $100,000 · SPY ${pct(spyRet)}
Rules v2 in force (max 8% per stock since Tue 14:12 IST). No rule breaks.

SOLD since last report
• NOVA  +$640 (+8.0%)  target hit. News: FDA approval (GlobeNewswire) https://example.com/...
• DRVN  −$208 (−3.4%)  stop hit.  News: analyst upgrade (Benzinga) https://example.com/...

BOUGHT since last report
• ALDN  170 @ $33.90 (5.8%)  positive FDA advisory vote (GlobeNewswire). Sell by Thu.

LEARNING
• Benzinga analyst ratings now muted: needs a second source

Cost yesterday $1.06 (AI calls). Dashboard: https://<app>/karthik

(Sample report. On a quiet day the BOUGHT section reads: "Nothing bought. 214 items read; 9 reached scoring; none passed.")`;
  return {
    mode: "demo", delayed: false, asOf: "2026-12-16T18:11:00Z", phase: "during", START, EQUITY, CASH, CAP, conditionsVersion: 2, conditionsSince: "Tue 15 Dec 14:12 IST", lastChange: "Max per stock 8% (Karthik, Tue 14:12 IST)",
    dayStartEquity: D.eq[D.STEPS_PER_DAY * 2 - 1], dayStartLabel: "Tue", todayBought: D.trades.filter((t) => t.d === 2).length, todaySold: D.closed.filter((t) => t.xd === 2).length,
    trades,
    sources: D.SOURCES.map((s) => ({ k: s.k, name: s.name, short: s.short, prior: s.prior, why: s.why, trust: trustOf(s.tr), right: s.right, wrong: s.wrong, hist: s.hist })),
    learn: D.LEARN.map((u) => ({ id: u.t.id, ticker: u.t.ticker, exitT: u.t.exitT ?? "", srcShort: u.S.short, before: u.before, after: u.after, excess: u.t.excess })),
    labels: D.xLabels, eq: D.eq, spy: D.spy, todayFrom: D.STEPS_PER_DAY * 2,
    ticks: [[0, "Mon 14"], [D.STEPS_PER_DAY, "Tue 15"], [D.STEPS_PER_DAY * 2, "Wed 16"]], todayTicks: [[0, "20:00"], [2, "21:00"], [4, "22:00"], [6, "23:00"]],
    trustLabels: ["Start (prior)", "End of Mon session", "End of Tue session", "Now (Wed, live)"], trustTicks: [[0, "Start"], [1, "Mon"], [2, "Tue"], [3, "Now"]],
    cost: D.COST, budget: { perDay: 5, todayUsd: 0.56, totalUsd: tot, calls: 212, tokens: "≈ 0.41M tokens in · 0.06M out", infraPerDay: 0 },
    funnel: D.FUNNEL, news: D.NEWS.map(([t, h, s, k, c]) => [`Wed ${t}`, h, s, k as "traded", c]), newsTotal: D.NEWS.length, why: D.WHY,
    inbox: D.INBOX.map((m) => ({ t: m.t, from: m.from, check: m.check as "ok", as: m.as, did: m.did, body: m.body, reply: m.reply })),
    reports: D.REPORTS.map(([d, t, x]) => ({ d, t, x, body: report })),
    jobs: D.JOBS, conds: D.CONDS as Pilot["conds"], consti: CONSTITUTION_CHIPS, versions: D.VERSIONS as [string, string][], activity: D.ACTIVITY,
    audit: [[`Largest position ${maxW.toFixed(1)}% ≤ cap ${CAP}%`, "ok"], [`Cash ${usd(Math.round(CASH))} ≥ floor; never negative`, "ok"], ["Oldest open hold: BRVX, day 3 of 3, exit order scheduled", "warnc"], ["Orders without a trade record: 0", "ok"], ["App records match Alpaca positions: 5 = 5", "ok"], ["News links that open: 19 / 19", "ok"], ["Account margin multiplier: 1 (no borrowing)", "ok"]],
    families: D.FAMILIES, kill: { active: false, types: [] }, breaches: 0,
    pace: { state: "onpace", expected: D.closed.length + D.openT.length, note: "Threshold stays at 0.62 while on pace." },
  };
}
