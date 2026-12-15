import { formatInTimeZone } from "date-fns-tz";
import { sql } from "./db";
import { behindPace } from "./engine/score";
import { CONSTITUTION_CHIPS, JOB_SCHEDULE, type CondRow, type CostRow, type InboxRow, type JobRow, type LearnRow, type NewsRow, type Pilot, type SourceRow, type Trade } from "./pilot";

type Row = Record<string, unknown>;
const IST = "Asia/Kolkata", ET = "America/New_York", START = 100000;
const dt = (x: unknown) => new Date(x as string | Date);
const num = (x: unknown, def = 0) => (x == null || x === "" ? def : Number(x));
const istFull = (x: unknown) => formatInTimeZone(dt(x), IST, "EEE d MMM HH:mm");
const istShort = (x: unknown) => formatInTimeZone(dt(x), IST, "EEE HH:mm");
const etFull = (x: unknown) => formatInTimeZone(dt(x), ET, "EEE d MMM HH:mm") + " ET";
const etDay = (x: unknown) => formatInTimeZone(dt(x), ET, "yyyy-MM-dd");
const pilotStart = () => process.env.PILOT_START ?? "2026-12-14";
const pilotEnd = () => process.env.PILOT_END ?? "2026-12-18";

const CATEGORY: [RegExp, string][] = [[/^earnings/, "Earnings"], [/^guidance/, "Guidance"], [/^(fda|trial)/, "Regulatory decision"], [/^contract/, "Contract / deal"], [/^m_and_a/, "M&A"], [/^(buyback|dividend)/, "Capital return"], [/^analyst/, "Analyst rating"]];
const category = (t: unknown) => CATEGORY.find(([re]) => re.test(String(t ?? "")))?.[1] ?? "Other";
const WHY_LABEL: Record<string, string> = { PRICED_IN: "Priced in (moved > 12% before entry)", NO_SPECIFIC_EVENT: "No specific event", LOW_MATERIALITY: "Low materiality", RUMOUR_UNCONFIRMED: "Rumour, unconfirmed", STALE_REHASH: "Old news repeated", EVIDENCE_NOT_FOUND: "Quote not found in the text", LINK_BROKEN: "News link did not open", INSUFFICIENT_AT_CAP: "Could not verify in 3 look-ups", BELOW_THRESHOLD: "Below the score threshold", SOURCE_MUTED: "Source muted, no corroboration", BEARISH_NO_POSITION: "Bearish (long-only)", ILLIQUID: "Illiquid / under $5", PRICE_TOO_LOW: "Illiquid / under $5", ALREADY_HELD: "Already held / daily limit", DAILY_LIMIT: "Already held / daily limit", REENTRY_BLOCKED: "Already held / daily limit", CAP_EXCEEDED: "Risk check failed (cap or cash)", CASH_FLOOR: "Risk check failed (cap or cash)", NOT_SINGLE_STOCK: "Not about one stock", AI_UNAVAILABLE: "AI unavailable (failed closed)" };
const INTENT: Record<string, string> = { condition_change: "Condition change", command: "Command", question: "Question", acknowledgement: "Acknowledgement", other: "Other" };

/** Entry sessions left (Friday counts half), from today in ET, for the pace rule. */
function remainingSessions(now: Date) {
  let n = 0; const end = pilotEnd();
  for (let i = 0; i < 7; i++) {
    const day = new Date(now.getTime() + i * 864e5), key = etDay(day), dow = Number(formatInTimeZone(day, ET, "i"));
    if (key > end) break; if (dow > 5) continue;
    if (i === 0 && Number(formatInTimeZone(now, ET, "HH")) >= 15) continue;
    n += dow === 5 ? 0.5 : 1;
  }
  return n;
}
const nearest = (ms: number[], t: number) => { if (!ms.length) return -1; let b = 0; for (let i = 1; i < ms.length; i++) if (Math.abs(ms[i] - t) < Math.abs(ms[b] - t)) b = i; return b; };

export async function getLivePilot(now = new Date()): Promise<Pilot> {
  const db = sql(), startIso = `${pilotStart()}T00:00:00-05:00`;
  const [conds, snaps, trows, tu, srcs, td, na, ds, inbox, reps, costs, jobs, audit, kills, fams, outs] = await Promise.all([
    db`select version, "values", diff, effective_from, applied_by, note from conditions order by version desc`,
    db`select ts, equity, cash, spy_price from equity_snapshots where mode='live' and ts >= ${startIso} order by ts`,
    db`select t.*, n.url as news_url, n.link_ok as news_link_ok, n.link_status as news_link_status, n.link_status as news_link_status, n.published_at as news_pub, n.headline as news_headline from trades t left join news_items n on n.id = t.news_id where t.mode='live' and t.status in ('open','closed') order by t.entry_filled_at nulls last`,
    db`select u.*, t.symbol, t.exit_filled_at from trust_updates u left join trades t on t.id = u.trade_id order by u.created_at`,
    db`select * from sources order by source_key`,
    db`select to_char(date,'YYYY-MM-DD') as d, source_key, trust from trust_daily order by date`,
    db`select a.verdict_code, a.created_at, a.ticker, i.headline, i.source_key from news_assessments a join news_items i on i.id = a.news_id where a.created_at >= now() - interval '3 days' order by a.created_at desc limit 300`,
    db`select * from daily_stats order by date desc limit 1`,
    db`select e.*, (select o.text_body from emails_out o where o.id = e.reply_email_id) as reply from emails_in e order by received_at desc limit 50`,
    db`select to_char(report_date,'Dy DD Mon') as d, sent_at, created_at, subject, text_body, status from emails_out where kind in ('report','final_report') order by created_at desc limit 10`,
    db`select to_char(created_at at time zone 'America/New_York','YYYY-MM-DD') as d, purpose, sum(cost_usd) as usd, sum(tokens_in) as tin, sum(tokens_out) as tout, count(*)::int as n from llm_calls group by 1,2 order by 1`,
    db`select distinct on (job) job, started_at, finished_at, status, detail, error from job_runs order by job, started_at desc`,
    db`select distinct on (check_name) check_name, ok, detail from audit_checks order by check_name, ts desc`,
    db`select type from kill_events where cleared_at is null order by triggered_at desc`,
    db`select slug, name, share, illustrative from families order by slug`,
    db`select kind, sent_at from emails_out where kind in ('report','final_report') and sent_at is not null order by sent_at desc limit 5`,
  ]) as Row[][];

  // conditions
  const cur = conds[0], v = (cur?.values ?? {}) as Record<string, number>, diff = (cur?.diff ?? {}) as Record<string, { from: unknown; to: unknown }>;
  const entryMax = new Map(conds.map((c) => { const x = c.values as Record<string, number>; return [Number(c.version), x.max_position_pct - x.entry_buffer_pct]; }));
  const cap = num(v.max_position_pct, 10);
  const pr = (label: string, key: string, f: (x: unknown) => string): CondRow => (diff[key] ? [label, f(diff[key].from), f(diff[key].to)] : [label, f(v[key])]);
  const p = (x: unknown) => `${x}%`;
  const condRows: CondRow[] = cur ? [
    pr("Max share of portfolio per stock", "max_position_pct", p),
    diff.max_position_pct ? ["New entries sized at most", `${num(diff.max_position_pct.from) - num(v.entry_buffer_pct)}%`, `${cap - num(v.entry_buffer_pct)}%`] : ["New entries sized at most", `${cap - num(v.entry_buffer_pct)}%`],
    pr("Cash floor", "min_cash_pct", p), pr("Sell within", "max_hold_trading_days", (x) => `${x} trading days (by 15:50 ET on the last day)`),
    ["Direction", v.allow_short ? "Long and short" : "Long only (bearish news only closes positions)"], ["Max open positions / new trades per day", `${v.max_open_positions} / ${v.max_new_trades_per_day}`],
    ["Score threshold", `${v.score_threshold} (${v.score_floor_when_behind} when behind pace, smaller size)`], ["Trading paused", v.trading_paused ? "Yes" : "No"],
  ] : [];

  // equity series
  const ms = snaps.map((s) => dt(s.ts).getTime());
  const eq = snaps.map((s) => num(s.equity, START)), spy0 = snaps.find((s) => s.spy_price != null)?.spy_price;
  let lastSpy = START; const spy = snaps.map((s) => { if (s.spy_price != null && spy0) lastSpy = (START * num(s.spy_price)) / num(spy0); return lastSpy; });
  const labels = snaps.map((s) => `${istFull(s.ts)} IST · ${formatInTimeZone(dt(s.ts), ET, "HH:mm")} ET`);
  const ticks: [number, string][] = []; snaps.forEach((s, i) => { if (i === 0 || etDay(s.ts) !== etDay(snaps[i - 1].ts)) ticks.push([i, formatInTimeZone(dt(s.ts), ET, "EEE d")]); });
  const today = snaps.length ? etDay(snaps[snaps.length - 1].ts) : etDay(now), tf = Math.max(0, snaps.findIndex((s) => etDay(s.ts) === today));
  const todayTicks: [number, string][] = []; let lastH = ""; for (let i = tf; i < snaps.length; i++) { const h = formatInTimeZone(dt(snaps[i].ts), IST, "HH"); if (h !== lastH && todayTicks.length < 8) todayTicks.push([i - tf, `${h}:00`]); lastH = h; }
  const EQUITY = eq.length ? eq[eq.length - 1] : START, CASH = snaps.length ? num(snaps[snaps.length - 1].cash, START) : START;

  // trust updates indexed by trade
  const srcShort = new Map(srcs.map((s) => [String(s.source_key), String(s.display_name).split(" (")[0]]));
  const upd = new Map<string, Row>(); tu.forEach((u) => { if (!upd.has(String(u.trade_id)) || u.source_key === undefined) upd.set(String(u.trade_id), u); });

  // quotes for cited news
  const ids = trows.map((t) => t.news_id).filter(Boolean);
  const qrows: Row[] = ids.length ? await db`select news_id, guarded from news_assessments where stage='deep' and news_id = any(${ids}::uuid[])` : [];
  const quote = new Map(qrows.map((q) => [String(q.news_id), String(((q.guarded as { evidence_quotes?: string[] } | null)?.evidence_quotes ?? [])[0] ?? "")]));

  const trades: Trade[] = trows.map((r) => {
    const open = r.status === "open", px = num(r.entry_avg_price), qty = num(r.qty), cur_ = open ? num(r.last_price, px) : num(r.exit_avg_price, px);
    const sc = (r.score_components ?? {}) as Record<string, number>, u = upd.get(String(r.id));
    const pnl = open ? (cur_ - px) * qty : num(r.pnl_usd, (cur_ - px) * qty), pct = open ? (cur_ / px - 1) * 100 : num(r.return_pct, (cur_ / px - 1) * 100), spyR = open ? 0 : num(r.spy_return_pct);
    const et = dt(r.entry_filled_at).getTime(), xt = r.exit_filled_at ? dt(r.exit_filled_at).getTime() : null;
    const rc = Array.isArray(r.risk_checks) ? (r.risk_checks as { name: string; ok: boolean; value: unknown; limit: unknown }[]) : [];
    return {
      id: String(r.id), ticker: String(r.symbol), company: String(r.company ?? r.symbol), event: String(r.news_headline ?? r.event_type ?? ""), etype: category(r.event_type), src: String(r.primary_source_key ?? ""),
      status: open ? "open" : "closed", open, qty, px, cur: cur_, pnl, pct, spy: spyR, excess: open ? pct : num(r.excess_pct, pct - spyR), weight: (px * qty) / (eq[nearest(ms, et)] ?? START) * 100, /* share of the portfolio when it was bought */
      entryTs: et, entryT: istShort(r.entry_filled_at), entryET: etFull(r.entry_filled_at), exitT: xt ? istShort(r.exit_filled_at) : null, exitET: xt ? etFull(r.exit_filled_at) : null, xpx: open ? null : cur_,
      exitNote: String(r.exit_reason_text ?? r.exit_reason_code ?? (open && r.exit_due_at ? `Open · sell by ${etFull(r.exit_due_at)}` : "")),
      entryLimit: num(r.entry_limit), stop: num(r.stop_price), target: num(r.target_price), entryMaxPct: entryMax.get(num(r.conditions_version)) ?? cap, conditionsVersion: num(r.conditions_version, 1),
      mat: num(sc.materiality), conf: num(sc.confidence), fresh: num(sc.freshness), gap: sc.gap_pct == null ? null : num(sc.gap_pct), trust: num(sc.trust), trustBefore: u ? num(u.trust_before) : null, trustAfter: u ? num(u.trust_after) : null, score: num(r.score),
      url: String(r.news_url ?? ""), linkOk: r.news_link_ok === true, linkNote: r.news_link_ok !== true ? "not confirmed" : num(r.news_link_status) >= 400 ? `opens in a browser; this publisher blocks automated checks (HTTP ${r.news_link_status})` : "opens ✓", pub: r.news_pub ? etFull(r.news_pub) : "", quote: quote.get(String(r.news_id)) ?? "", reason: String(r.reason_text ?? ""), reasonSource: String(r.reason_source ?? ""),
      checks: rc.map((c) => ({ label: `${c.name}: ${c.value} (limit ${c.limit})`, ok: !!c.ok })), entryIdx: nearest(ms, et), exitIdx: xt ? nearest(ms, xt) : null,
    };
  });
  const closed = trades.filter((t) => !t.open), openT = trades.filter((t) => t.open);

  // sources and trust history
  const dates = [...new Set(td.map((x) => String(x.d)))];
  const sources: SourceRow[] = srcs.map((s) => {
    const k = String(s.source_key), prior = num(s.prior), series = dates.map((d) => num(td.find((x) => String(x.d) === d && x.source_key === k)?.trust, NaN));
    let last = prior; const hist = [prior, ...series.map((x) => (last = Number.isNaN(x) ? last : x)), num(s.trust, prior)];
    return { k, name: String(s.display_name), short: String(srcShort.get(k)), prior, why: String(s.why_chosen ?? ""), trust: num(s.trust, prior), right: num(s.right_count), wrong: num(s.wrong_count), hist };
  });
  const trustLabels = ["Start (prior)", ...dates.map((d) => formatInTimeZone(new Date(`${d}T12:00:00Z`), ET, "EEE d MMM")), "Now"];
  const learn: LearnRow[] = [...tu].reverse().slice(0, 20).map((u) => ({ id: String(u.id), ticker: String(u.symbol ?? ""), exitT: u.exit_filled_at ? istShort(u.exit_filled_at) : istShort(u.created_at), srcShort: String(srcShort.get(String(u.source_key)) ?? u.source_key), before: num(u.trust_before), after: num(u.trust_after), excess: num(u.excess_pct) }));

  // news, funnel
  const kind = (c: string): NewsRow[3] => (c === "TRADED" || c === "PLANNED" ? "traded" : c === "MACRO_CONTEXT" ? "context" : "rejected");
  const news: NewsRow[] = na.slice(0, 60).map((a) => [istShort(a.created_at), String(a.headline), String(a.source_key), kind(String(a.verdict_code)), `${a.verdict_code}${a.ticker ? ` · ${a.ticker}` : ""}`]);
  const whyMap = new Map<string, number>(); na.forEach((a) => { if (kind(String(a.verdict_code)) === "rejected") { const l = WHY_LABEL[String(a.verdict_code)] ?? String(a.verdict_code); whyMap.set(l, (whyMap.get(l) ?? 0) + 1); } });
  const f = ds[0] ?? {};
  const vc = (c: unknown) => String(c), rel = na.filter((a) => !["NOT_RELEVANT", "TICKER_UNVERIFIED", "AI_UNAVAILABLE"].includes(vc(a.verdict_code))).length, spec = na.filter((a) => !["NOT_RELEVANT", "TICKER_UNVERIFIED", "AI_UNAVAILABLE", "LOW_MATERIALITY", "NOT_SPECIFIC"].includes(vc(a.verdict_code))).length; // before the daily stats row exists, count straight from the assessments
  const funnel: [string, number][] = [["News items read", Math.max(num(f.news_read), na.length)], ["About a tradable US stock", Math.max(num(f.relevant), rel)], ["Specific, material event", Math.max(num(f.specific), spec)], ["Score ≥ threshold", num(f.above_threshold)], ["Passed every risk check", num(f.passed_risk)], ["Filled at Alpaca", num(f.filled)]];

  // email
  const inboxRows: InboxRow[] = inbox.map((e) => {
    const st = String(e.sender_status), known = st === "verified" || st === "from_matches_unverified";
    return { t: istFull(e.received_at), from: String(e.from_addr), check: st === "verified" ? "ok" : st === "from_matches_unverified" ? "warn" : /notice|notif/i.test(String(e.action_taken)) ? "bad" : "none", as: INTENT[String(e.intent)] ?? "Other", did: String(e.action_taken ?? e.status ?? ""), body: known ? String(e.text_body ?? "") : "(hidden: this sender is not the authorised address)", reply: String(e.reply ?? "(no reply)") };
  });
  const reports = reps.map((r) => ({ d: String(r.d), t: r.sent_at ? `${formatInTimeZone(dt(r.sent_at), IST, "HH:mm:ss")} IST` : "not sent", x: String(r.subject ?? "").replace(/^Anchorline pilot · /, ""), body: String(r.text_body ?? "") }));

  // cost
  const byDay = new Map<string, CostRow>(), todayKey = etDay(now); let total = 0, todayUsd = 0, calls = 0, tin = 0, tout = 0;
  costs.forEach((c) => { const d = String(c.d), row = byDay.get(d) ?? { d: formatInTimeZone(new Date(`${d}T12:00:00Z`), ET, "EEE d") + (d === todayKey ? "*" : ""), news: 0, reason: 0, email: 0 }; const usd = num(c.usd), pu = String(c.purpose);
    if (pu === "triage" || pu === "deep_read") row.news += usd; else if (pu === "reason") row.reason += usd; else row.email += usd; byDay.set(d, row); total += usd; if (d === todayKey) { todayUsd += usd; calls += num(c.n); tin += num(c.tin); tout += num(c.tout); } });
  const m = (x: number) => (x >= 1e6 ? `${(x / 1e6).toFixed(2)}M` : `${Math.round(x / 1e3)}k`);
  const infra = num(process.env.INFRA_COST_PER_DAY_USD);

  // jobs, audit, activity
  const jobRows: JobRow[] = Object.keys(JOB_SCHEDULE).map((name) => { const j = jobs.find((x) => x.job === name); if (!j) return [name, JOB_SCHEDULE[name], "—", "—", "waiting", "not run yet"]; const took = j.finished_at ? `${((dt(j.finished_at).getTime() - dt(j.started_at).getTime()) / 1000).toFixed(1)} s` : "—"; return [name, JOB_SCHEDULE[name], istShort(j.started_at), took, String(j.status), j.error ? String(j.error).slice(0, 80) : j.detail ? JSON.stringify(j.detail).slice(0, 70) : ""]; });
  const auditRows = audit.map((a): [string, "ok" | "warnc" | "bad"] => [`${String(a.check_name).replace(/_/g, " ")}${(a.detail as { summary?: string } | null)?.summary ? `: ${(a.detail as { summary: string }).summary}` : ""}`, a.ok ? "ok" : "bad"]);
  const ev: { ts: number; text: string }[] = [];
  trades.forEach((t) => { ev.push({ ts: t.entryTs, text: `Bought ${t.qty} ${t.ticker} at $${t.px.toFixed(2)} (${t.event || t.etype}).` }); if (t.exitT) ev.push({ ts: dt(trows.find((r) => r.id === t.id)?.exit_filled_at).getTime(), text: `Sold ${t.qty} ${t.ticker} at $${(t.xpx ?? 0).toFixed(2)}, ${t.exitNote}.` }); });
  outs.forEach((o) => ev.push({ ts: dt(o.sent_at).getTime(), text: "Evening report sent to squad_1@pg27.mesaschool.co." }));
  conds.filter((c) => Number(c.version) > 1).forEach((c) => ev.push({ ts: dt(c.effective_from).getTime(), text: `Conditions v${c.version} applied (${c.note ?? "email change"}).` }));
  const activity = ev.sort((a, b) => b.ts - a.ts).slice(0, 8).map((e): [string, string] => [istShort(new Date(e.ts)), e.text]);

  // phase and pace
  const nowMs = now.getTime(), phase = nowMs < Date.parse(`${pilotStart()}T14:30:00Z`) ? "before" : nowMs > Date.parse(`${pilotEnd()}T21:00:00Z`) ? "after" : "during";
  const expected = closed.length + openT.length, target = num(v.min_completed_trades_target, 20), behind = behindPace({ completed: closed.length, open: openT.length, target, remainingSessions: remainingSessions(now) });
  const breaches = audit.filter((a) => !a.ok).length, lastAt = snaps.length ? snaps[snaps.length - 1].ts : null;

  return {
    mode: "live", delayed: false, asOf: now.toISOString(), phase, START, EQUITY, CASH, CAP: cap, conditionsVersion: num(cur?.version, 1), conditionsSince: cur?.effective_from ? `${istFull(cur.effective_from)} IST` : "—",
    lastChange: cur?.diff && Object.keys(diff).length ? `${String(cur.note ?? "Changed by email")}` : "Pilot rules from the brief",
    dayStartEquity: tf > 0 ? eq[tf - 1] : START, dayStartLabel: tf > 0 ? formatInTimeZone(dt(snaps[tf - 1].ts), ET, "EEE") : "the start", todayBought: trades.filter((t) => etDay(t.entryTs) === today).length, todaySold: closed.filter((t) => trows.find((r) => r.id === t.id)?.exit_filled_at && etDay(trows.find((r) => r.id === t.id)!.exit_filled_at) === today).length,
    trades, sources, learn, labels, eq, spy, todayFrom: tf, ticks, todayTicks, trustLabels, trustTicks: trustLabels.map((l, i) => [i, l.split(" ").slice(0, 2).join(" ").replace("(prior)", "")] as [number, string]),
    cost: [...byDay.values()].slice(-7), budget: { perDay: num(process.env.LLM_DAILY_BUDGET_USD, 5), todayUsd: todayUsd + infra, totalUsd: total, calls, tokens: calls ? `≈ ${m(tin)} tokens in · ${m(tout)} out` : "no AI calls yet", infraPerDay: infra },
    funnel, news, why: [...whyMap.entries()].sort((a, b) => b[1] - a[1]), inbox: inboxRows, reports, jobs: jobRows, conds: condRows, consti: CONSTITUTION_CHIPS,
    versions: conds.map((c): [string, string] => [`v${c.version} · ${istFull(c.effective_from)} IST`, String(c.note ?? c.applied_by ?? "")]), activity, audit: auditRows,
    families: fams.map((x) => ({ slug: String(x.slug), name: String(x.name), share: num(x.share), illustrative: x.illustrative !== false })), kill: { active: kills.length > 0, types: kills.map((k) => String(k.type)) }, breaches,
    pace: phase === "before" ? { state: "notstarted", expected, note: "The pilot starts Mon 14 Dec at 20:00 IST." } : { state: behind ? "behind" : "onpace", expected, note: behind ? "Behind pace: items scoring 0.50–0.62 may trade at the smallest size." : "Threshold stays at 0.62 while on pace." },
    ...(lastAt ? {} : {}),
  } satisfies Pilot;
}

export const emptyLivePilot = (delayed = true): Pilot => ({
  mode: "live", delayed, asOf: new Date().toISOString(), phase: "before", START, EQUITY: START, CASH: START, CAP: 10, conditionsVersion: 1, conditionsSince: "—", lastChange: "Pilot rules from the brief",
  dayStartEquity: START, dayStartLabel: "the start", todayBought: 0, todaySold: 0, trades: [], sources: [], learn: [], labels: [], eq: [], spy: [], todayFrom: 0, ticks: [], todayTicks: [], trustLabels: [], trustTicks: [],
  cost: [], budget: { perDay: 5, todayUsd: 0, totalUsd: 0, calls: 0, tokens: "no AI calls yet", infraPerDay: 0 }, funnel: [], news: [], why: [], inbox: [], reports: [], jobs: [], conds: [], consti: CONSTITUTION_CHIPS, versions: [], activity: [], audit: [],
  families: Array.from({ length: 14 }, (_, i) => ({ slug: `family-${String(i + 1).padStart(2, "0")}`, name: `Family ${String(i + 1).padStart(2, "0")}`, share: 1 / 14, illustrative: true })), kill: { active: false, types: [] }, breaches: 0,
  pace: { state: "notstarted", expected: 0, note: "The pilot starts Mon 14 Dec at 20:00 IST." },
});
