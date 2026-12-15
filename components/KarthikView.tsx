"use client";
import { useMemo, useState } from "react";
import { derive, srcNameOf, whyOf, type Trade } from "@/lib/pilot";
import { perDay, positionPct, returns, stageNews, titles } from "@/lib/story";
import { Chip, Kpi, LineChart, Ring, Seg, Spark, arrow, cls, pct, sgnUsd, usd, type Marker } from "./ui";
import { Columns, HBars, Meter } from "./Charts";
import { Deck, Empty, Guide, type Chapter, type Slide } from "./Deck";
import { usePilot, useUi } from "./Shell";

const usd2 = (x: number) => `$${x.toFixed(2)}`;
const STAGE_INFO = [
  "Every headline the system reads from its sources, de-duplicated and link-checked.",
  "The AI reads each one and names the US stock it is about. Code then checks the ticker is real and tradable.",
  "Only a specific, material event passes: earnings, a deal, guidance, a filing. Vague stories stop here.",
  "A score is computed in code from materiality, freshness and how far the source is trusted.",
  "Position cap, cash floor, daily limits and kill switches. One failure means no order.",
  "A bracket order at Alpaca paper, with a stop and a target. Sold within three trading days.",
];
const STAGES = ["News items read", "About a tradable US stock", "Specific, material event", "Score ≥ threshold", "Passed every risk check", "Filled at Alpaca"];

export function KarthikView() {
  const p = usePilot(), t = titles(p);
  const [stage, setStage] = useState(2), [sel, setSel] = useState<string | null>(null);
  const chapters: Chapter[] = [{ id: "ov", label: "Overview" }, { id: "tr", label: "Trades", count: p.trades.length }, { id: "nw", label: "News & decisions", count: p.news.length }, { id: "src", label: "Sources & learning" }, { id: "rules", label: "Rules & emails" }, { id: "cost", label: "Costs & health" }];
  const slides: Slide[] = [
    { id: "stand", chapter: "ov", kicker: "Overview · Where we stand", title: t.stand, main: <StandMain />, side: <StandSide />, source: "Source: Alpaca paper account, stored verdicts and AI-call costs" },
    { id: "perf", chapter: "ov", kicker: "Overview · Performance", title: t.perf, sub: "Both lines start at $100,000, so the gap between them is the whole story.", main: <PerfMain />, side: <PerfSide />, source: "Source: Alpaca equity snapshots every minute; SPY from Alpaca market data" },
    { id: "funnel", chapter: "ov", kicker: "Overview · How a headline becomes a trade", title: t.funnel, sub: "Click a stage to see what it does and the latest headlines that reached it.", main: <FunnelMain stage={stage} setStage={setStage} />, side: <FunnelSide stage={stage} />, source: "Source: one stored verdict per headline (every item ends with exactly one reason code)" },
    { id: "pace", chapter: "ov", kicker: "Overview · The 20-trade goal", title: t.pace, sub: "Each column is the trades opened that day. The dashed line is the daily rate that reaches 20 by Friday.", main: <PaceMain />, side: <PaceSide />, source: "Source: Alpaca fills; goal and pace rule from the pilot brief" },
    { id: "risk", chapter: "ov", kicker: "Overview · Risk", title: t.risk, sub: "Every position as a share of the portfolio. Entries are sized below the cap so a price move cannot push one over it.", main: <RiskMain />, side: <RiskSide />, source: "Source: Alpaca positions at last price; rules from the conditions in force" },
    { id: "pnl", chapter: "tr", kicker: "Trades · Result of each trade", title: t.trades, sub: "One column per trade, oldest on the left. Click a column for its reason and news link.", main: <PnlMain sel={sel} setSel={setSel} />, side: <PnlSide sel={sel} />, source: "Source: Alpaca fills (average price in and out)" },
    { id: "log", chapter: "tr", kicker: "Trades · Trade log", title: "Every trade, its reason and its news link", sub: "Filter, sort, export, and click a row for the order ids, score breakdown and what the system learned.", main: <TradeLog />, source: "Source: pilot database, mirrored from Alpaca orders by client_order_id" },
    { id: "why", chapter: "nw", kicker: "News & decisions · Why no trade", title: t.why, sub: "Every item gets one verdict and a reason code, so a quiet day is explainable.", main: <NewsList />, side: <WhySide />, source: "Source: stored verdicts, last 3 days" },
    { id: "trust", chapter: "src", kicker: "Sources & learning · Trust", title: t.trust, sub: "A trade that beats the S&P 500 counts as right for its source, one that trails counts as wrong.", main: <TrustMain />, side: <TrustSide />, source: "Source: trust_updates written the moment each trade closed" },
    { id: "sources", chapter: "src", kicker: "Sources & learning · The sources", title: t.sources, sub: "Below 0.35 a source can no longer start a trade alone; it needs a second source to agree.", main: <SourcesTable />, source: "Source: sources table (prior, right, wrong, trust)" },
    { id: "rules", chapter: "rules", kicker: "Rules & emails · What is in force", title: t.rules, sub: "Changed only by email from the authorised sender. Highlighted rows show what the last email changed.", main: <RulesMain />, side: <RulesSide />, source: "Source: versioned conditions; the constitution is fixed in code" },
    { id: "mail", chapter: "rules", kicker: "Rules & emails · Reports and inbox", title: t.mail, sub: "Email text is data, never a command: only the verified authorised sender can change a rule.", wide: true, main: <InboxMain />, side: <ReportsSide />, source: "Source: emails_in and emails_out" },
    { id: "cost", chapter: "cost", kicker: "Costs & health · What it costs to run", title: t.cost, sub: "AI calls by purpose. Hosting, database, email and Alpaca are on free tiers.", main: <CostMain />, side: <CostSide />, source: "Source: every model call is logged with its tokens and price" },
    { id: "health", chapter: "cost", kicker: "Costs & health · Independent checks", title: t.health, sub: "The auditor reads Alpaca directly, not this app's own database.", main: <JobsMain />, side: <HealthSide />, source: "Source: audit_checks and job_runs" },
  ];
  return <Deck slides={slides} chapters={chapters} />;
}

/* ---------- Overview ---------- */
function StandMain() {
  const p = usePilot(), { goTab } = useUi(), { EQUITY, START, CASH, CAP } = p, { closed, openT, realised, unreal, wins } = derive(p), { ret, spyRet } = returns(p);
  const maxW = Math.max(0, ...openT.map((t) => positionPct(t, EQUITY))), dayStart = p.dayStartEquity;
  return <div>
    <div className="muted small" data-testid="kpi-portfolio-value">Portfolio value</div>
    <div className="hero num" data-testid="hero-value">{usd(EQUITY)}</div>
    <div className="hero-sub"><span className={cls(EQUITY - START)}>{arrow(ret)} {sgnUsd(EQUITY - START)} ({pct(ret, 2)})</span> since $100,000 · S&amp;P 500 {pct(spyRet, 2)}</div>
    <div className="tiles" style={{ marginTop: 26 }}>
      <Kpi lab="vs S&P 500 (SPY)" val={<span className={cls(ret - spyRet)}>{pct(ret - spyRet, 2)}</span>} note={`Portfolio ${pct(ret, 2)} · SPY ${pct(spyRet, 2)}`} />
      <Kpi lab="Today" val={<span className={cls(EQUITY - dayStart)}>{sgnUsd(EQUITY - dayStart)}</span>} note={`${p.todayBought} bought, ${p.todaySold} sold`} />
      <Kpi lab="Cash" val={usd(CASH)} note={`${((CASH / EQUITY) * 100).toFixed(1)}% · floor 5% · never borrowed`} />
      <Kpi lab="Completed trades" val={<>{closed.length}<span className="muted" style={{ fontSize: 14 }}> / 20</span></>} note={p.pace.state === "notstarted" ? "goal by Fri 18 Dec" : p.pace.state === "behind" ? "behind pace" : "on pace"} />
      <Kpi lab="Win rate (beat SPY)" val={`${wins} of ${closed.length}`} note={<>realised <span className={cls(realised)}>{sgnUsd(realised)}</span></>} />
      <Kpi lab="Open positions" val={openT.length} note={<>unrealised <span className={cls(unreal)}>{sgnUsd(unreal)}</span> · largest {maxW.toFixed(1)}%</>} />
      <Kpi lab="Running cost today" val={usd2(p.budget.todayUsd)} note={`pilot total ${usd2(p.budget.totalUsd)} · budget ${usd2(p.budget.perDay)}/day`} />
      <Kpi lab="Rules in force" val={`v${p.conditionsVersion}`} note={<>max {CAP}% per stock · <button className="linkbtn" onClick={() => goTab("rules")}>see rules</button></>} />
    </div></div>;
}
function StandSide() {
  const p = usePilot();
  return <>
    <div className="row" style={{ flexWrap: "wrap", gap: 6 }}><Chip kind={p.breaches ? "bad" : "ok"}>{p.breaches ? `${p.breaches} rule check failing` : "All rules held"}</Chip><Chip kind={p.kill.active ? "bad" : "ok"}>{p.kill.active ? `Kill switch: ${p.kill.types.join(", ")}` : "No kill switch tripped"}</Chip><Chip kind={p.breaches ? "bad" : "ok"}>Auditor: {p.breaches} breaches</Chip></div>
    {!p.trades.length && <div className="callout"><b>Waiting for the first trade.</b> The system buys only after the US open (entries start 20:05 IST, 09:35 ET). Everything here fills in from real Alpaca paper fills and stored news; nothing is sample data.</div>}
    <Guide title="What you are looking at"><ul><li><b>Paper money only.</b> $100,000 in an Alpaca paper account, trading on its own every US day, 14–18 Dec.</li><li><b>AI reads, code decides.</b> The model writes words; every limit, score and order is checked in code.</li><li><b>Every trade is explained</b> by a written reason, its news link and the checks it passed.</li></ul></Guide>
    <Guide title="Move around"><ul><li>Scroll, or press <b>←</b> <b>→</b> between slides.</li><li>Click a bar, column or ▲▼ marker to open the trade.</li><li><b>o</b> shows all slides · <b>f</b> presents · <b>t</b> switches theme.</li></ul></Guide>
  </>;
}

function PerfMain() {
  const { openTrade } = useUi(), p = usePilot(), [range, setRange] = useState<"all" | "today">("all"), { eq, spy, trades } = p, from = range === "all" ? 0 : p.todayFrom;
  const markers: Marker[] = [];
  trades.forEach((t) => {
    const ie = t.entryIdx - from;
    if (t.entryIdx >= 0 && ie >= 0) markers.push({ i: ie, kind: "in", label: `Bought ${t.ticker}, open details`, onClick: () => openTrade(t.id), tip: <><b>▲ Bought {t.ticker}</b><br />{t.event}<br /><span className="muted">{t.entryT} IST · click for details</span></> });
    if (!t.open) { const ix = (t.exitIdx ?? -1) - from; if (t.exitIdx != null && ix >= 0) markers.push({ i: ix, kind: "out", label: `Sold ${t.ticker}, open details`, onClick: () => openTrade(t.id), tip: <><b>▼ Sold {t.ticker}</b> <span className={cls(t.pnl)}>{sgnUsd(t.pnl)}</span><br />{t.exitNote}<br /><span className="muted">click for details</span></> }); }
  });
  return <>
    <div className="spread" style={{ marginBottom: 10, flexWrap: "wrap" }}>
      <div className="legend" style={{ margin: 0 }}><span><i style={{ background: "var(--c1)" }} />Portfolio</span><span><i style={{ background: "none", borderTop: "3px dashed var(--bench)", height: 0 }} />S&amp;P 500 (SPY), same $100,000</span><span>▲ bought · ▼ sold</span></div>
      <Seg label="Range" opts={[["all", "Pilot"], ["today", "Today"]]} value={range} onChange={setRange} /></div>
    {eq.length - from < 2 ? <Empty title="The line starts at the open">The first point is stored a minute after the US market opens (20:00 IST). Until then the portfolio is simply $100,000 in cash.</Empty>
      : <LineChart aria="Portfolio versus S&P 500, both indexed to $100,000" h={320} markers={markers} labels={p.labels.slice(from)} ticks={range === "all" ? p.ticks : p.todayTicks}
        series={[{ name: "Portfolio", values: eq.slice(from), color: "var(--c1)" }, { name: "S&P 500 (SPY), same $100,000", values: spy.slice(from), color: "var(--bench)", dash: "6 4", label: "SPY" }]} />}
  </>;
}
function PerfSide() {
  const p = usePilot(), { ret, spyRet, diff } = returns(p), { EQUITY, dayStartEquity } = p;
  return <>
    <div><h4>Return since the start</h4><div className={`hero num ${cls(ret)}`} style={{ fontSize: 40 }}>{pct(ret, 2)}</div><div className="muted small">S&amp;P 500 {pct(spyRet, 2)} · gap {pct(diff, 2)}</div></div>
    <div><h4>Today</h4><div className={`num ${cls(EQUITY - dayStartEquity)}`} style={{ fontSize: 24, fontWeight: 700 }}>{sgnUsd(EQUITY - dayStartEquity)}</div><div className="muted small">{pct((EQUITY / dayStartEquity - 1) * 100, 2)} since {p.dayStartLabel === "the start" ? "the start" : `${p.dayStartLabel} close`}</div></div>
    <Guide><ul><li><b>Solid blue</b> is the portfolio. <b>Dashed grey</b> is what $100,000 would be worth in the S&amp;P 500.</li><li>Above the dashed line means the system is beating a simple index fund.</li><li>Hover for values; click a ▲ or ▼ to open that trade.</li></ul></Guide>
  </>;
}

function FunnelMain({ stage, setStage }: { stage: number; setStage: (n: number) => void }) {
  const p = usePilot(), f = p.funnel.length ? p.funnel : STAGES.map((l): [string, number] => [l, 0]);
  return <HBars tid="stage" aria="News funnel, from headlines read to trades filled" selected={String(stage)} onSelect={(id) => setStage(Number(id))} rows={f.map(([l, v], i) => ({ id: String(i), label: <><span className="muted num">{i + 1}</span> {l}</>, value: v, tip: <><b>{l}</b><br />{v.toLocaleString("en-US")} items{i > 0 && f[i - 1][1] ? <span className="muted"> · {Math.round((v / f[i - 1][1]) * 100)}% of the previous stage</span> : null}</> }))} />;
}
function FunnelSide({ stage }: { stage: number }) {
  const p = usePilot(), { goTab } = useUi(), f = p.funnel.length ? p.funnel : STAGES.map((l): [string, number] => [l, 0]), rows = stageNews(p, stage);
  return <>
    <div><h4>Stage {stage + 1} of 6</h4><div style={{ fontSize: 19, fontWeight: 650, lineHeight: 1.25 }}>{f[stage][0]}</div><div className="num" style={{ fontSize: 30, fontWeight: 700, margin: "4px 0" }}>{f[stage][1].toLocaleString("en-US")}</div><p className="muted" style={{ margin: 0, fontSize: 14 }}>{STAGE_INFO[stage]}</p></div>
    <div><h4>Latest headlines that reached it</h4>
      {!rows.length && <p className="muted small" style={{ margin: 0 }}>None yet at this stage. {stage >= 3 ? "Entries are considered from 20:05 IST (09:35 ET)." : ""}</p>}
      {rows.slice(0, 4).map(([t, h, s, , c]) => <div key={t + h} style={{ margin: "0 0 10px" }}><div style={{ fontSize: 13.5, lineHeight: 1.35 }}>{h}</div><div className="muted small">{t} · {srcNameOf(p, s)} · <span className="mono">{c}</span></div></div>)}
      <button className="linkbtn small" onClick={() => goTab("nw")}>See every decision →</button></div>
  </>;
}

function PaceMain() {
  const p = usePilot(), days = perDay(p);
  return <Columns aria="Trades opened per pilot day" h={290} yfmt={(v) => String(v)} keys={[{ key: "done", label: "Completed", color: "var(--c1)" }, { key: "open", label: "Still open", color: "var(--seq-soft)" }]} refLine={{ value: 4, label: "4 a day reaches 20 by Friday" }}
    valFmt={(_, total) => (total ? String(total) : "")}
    cols={days.map((d) => ({ id: d.d, label: d.label, parts: [{ key: "done", value: d.done }, { key: "open", value: d.open }], tip: <><b>{d.label} Dec</b><br />{d.done} completed · {d.open} still open{d.macro ? <><br /><span className="muted">Macro: {d.macro}</span></> : null}</> }))} />;
}
function PaceSide() {
  const p = usePilot(), { closed, openT } = derive(p);
  return <>
    <div className="row" style={{ gap: 16 }}><Ring done={closed.length} goal={20} /><div><b className={p.pace.state === "behind" ? "down" : "up"}>{p.pace.state === "notstarted" ? "Not started" : p.pace.state === "behind" ? "▼ Behind pace" : "▲ On pace"}</b><div className="small muted" style={{ marginTop: 3 }}>{closed.length} of 20 completed<br />{openT.length} open, all sold by Friday{p.pace.state !== "notstarted" && <><br />≈ {p.pace.expected} expected in total</>}</div></div></div>
    <div className="callout">{p.pace.note}</div>
    <Guide><ul><li><b>Dark blue</b> = trades opened that day that have already closed. <b>Light blue</b> = still open.</li><li>A trade needs a specific news event, so a quiet day may add none. When behind, the score bar drops from 0.62 to 0.50 at smaller size.</li></ul></Guide>
  </>;
}

function RiskMain() {
  const p = usePilot(), { openTrade } = useUi(), { EQUITY, CASH, CAP } = p, { openT } = derive(p), rows = [...openT].map((t) => ({ t, w: positionPct(t, EQUITY) })).sort((a, b) => b.w - a.w), cash = (CASH / EQUITY) * 100;
  return <>
    {rows.length ? <HBars aria="Open positions as a share of the portfolio" max={Math.max(12, CAP * 1.2)} refLine={{ value: CAP, label: `Cap ${CAP}%` }} fmt={(v) => `${v.toFixed(1)}%`} onSelect={(id) => openTrade(id)}
      rows={rows.map(({ t, w }) => ({ id: t.id, label: <><b>{t.ticker}</b> <span className="muted">{t.company}</span></>, value: w, tip: <><b>{t.ticker}</b> {w.toFixed(1)}% of the portfolio<br /><span className="muted">{t.qty} shares · click for details</span></> }))} />
      : <Empty title="No position is open">When the system buys, each position appears here as a bar. The dashed line is the {CAP}% cap; entries are sized at most {(CAP - 1.5).toFixed(1)}% so a price move cannot push one over.</Empty>}
    <div style={{ marginTop: 28 }}><Meter value={cash} mark={{ at: 5, label: "Cash floor 5%" }} label={<>Cash <b className="num">{cash.toFixed(1)}%</b> of the portfolio · {usd(CASH)}</>} aria={`Cash is ${cash.toFixed(1)} percent of the portfolio, floor 5 percent`} /></div>
  </>;
}
function RiskSide() {
  const p = usePilot();
  return <>
    <div><h4>Latest activity</h4><ul className="timeline">{!p.activity.length && <li className="muted">Nothing yet.</li>}{p.activity.slice(0, 6).map(([t, x]) => <li key={t + x}><span className="muted num">{t} IST</span><br />{x}</li>)}</ul></div>
    <Guide><ul><li>Each bar is one stock&apos;s share of the portfolio; the <b>dashed line</b> is the cap.</li><li>The account never borrows: cash cannot go below zero, and a 5% floor stays untouched.</li></ul></Guide>
  </>;
}

/* ---------- Trades ---------- */
function PnlMain({ sel, setSel }: { sel: string | null; setSel: (id: string) => void }) {
  const p = usePilot(), ordered = useMemo(() => [...p.trades].sort((a, b) => a.entryTs - b.entryTs), [p.trades]);
  if (!ordered.length) return <Empty title="No trade yet">Each trade becomes a column here: green above the line for a gain, red below for a loss, the amount printed on top. The first entries are possible from 20:05 IST (09:35 ET).</Empty>;
  return <Columns aria="Profit or loss of each trade in dollars" signed h={300} yfmt={(v) => (v < 0 ? "−" : "") + "$" + Math.abs(v).toLocaleString("en-US")} keys={[{ key: "pnl", label: "Profit or loss", color: "var(--good)" }]} selected={sel} onSelect={setSel}
    valFmt={(_, v) => `${v >= 0 ? "▲" : "▼"} ${sgnUsd(v)}`}
    cols={ordered.map((t) => ({ id: t.id, label: t.ticker, sub: t.entryT.split(" ")[0], faint: t.open, color: t.pnl >= 0 ? "var(--good)" : "var(--crit)", parts: [{ key: "pnl", value: t.pnl }], tip: <><b>{t.ticker}</b> · {t.open ? "open" : "closed"}<br /><span className={cls(t.pnl)}>{sgnUsd(t.pnl, 2)} ({pct(t.pct)})</span> · vs SPY {pct(t.excess)}<br /><span className="muted">{t.event}</span></> }))} />;
}
function PnlSide({ sel }: { sel: string | null }) {
  const p = usePilot(), { openTrade } = useUi(), { closed, openT, realised, unreal, wins } = derive(p), t: Trade | undefined = p.trades.find((x) => x.id === sel) ?? undefined;
  const best = [...closed].sort((a, b) => b.pnl - a.pnl);
  return <>
    <div className="tiles" style={{ gridTemplateColumns: "1fr 1fr" }}>
      <Kpi lab="Closed" val={closed.length} note={`${wins} beat the S&P 500`} /><Kpi lab="Open" val={openT.length} note={<>unrealised <span className={cls(unreal)}>{sgnUsd(unreal)}</span></>} />
      <Kpi lab="Realised P&L" val={<span className={cls(realised)}>{sgnUsd(realised)}</span>} note="closed trades only" />{best.length ? <Kpi lab="Best / worst" val={<span className="small"><span className="up">{best[0].ticker} {sgnUsd(best[0].pnl)}</span></span>} note={<span className={cls(best[best.length - 1].pnl)}>{best[best.length - 1].ticker} {sgnUsd(best[best.length - 1].pnl)}</span>} /> : <Kpi lab="Best / worst" val="n/a" note="no trade closed yet" />}</div>
    {t ? <div className="storycard"><div className="spread"><b>{t.ticker} · {t.company}</b><span className={`num ${cls(t.pnl)}`}>{sgnUsd(t.pnl, 2)}</span></div>
      <p className="small" style={{ margin: "8px 0", lineHeight: 1.55 }}>{t.reason.length > 260 ? t.reason.slice(0, 259) + "…" : t.reason || "No reason stored."}</p>
      <div className="small muted">{t.url ? <a href={t.url} target="_blank" rel="noopener noreferrer">News link ↗</a> : "No link"} · {t.linkNote}</div>
      <button className="btn" style={{ marginTop: 10 }} onClick={() => openTrade(t.id)}>Open full details</button></div>
      : <Guide><ul><li><b>Green ▲</b> is a gain, <b>red ▼</b> a loss; gains sit above the zero line and losses below it, so colour is never the only cue. Hover a column for the amount.</li><li>Pale columns are trades still open (unrealised).</li><li>Click a column to read why the system bought it.</li></ul></Guide>}
  </>;
}

type SortKey = "entry" | "ticker" | "event" | "src" | "weight" | "pnl" | "excess" | "status" | "id";
/** One row per trade, exactly as shown. A leading = + - @ is neutralised so a spreadsheet never runs text from a headline. */
function csv(rows: Trade[]) {
  const cell = (x: unknown) => { let v = x == null ? "" : String(x); if (/^[=+@\t\r-]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
  const head = ["trade_id", "ticker", "company", "news", "source", "bought_et", "qty", "entry_price", "weight_pct", "status", "sold_et", "exit_price", "pnl_usd", "return_pct", "vs_spy_pct", "exit_reason", "news_url", "reason"];
  const lines = rows.map((t) => [t.id, t.ticker, t.company, t.event, t.src, t.entryET, t.qty, t.px, t.weight.toFixed(2), t.status, t.exitET, t.xpx, t.pnl.toFixed(2), t.pct.toFixed(2), t.excess.toFixed(2), t.exitNote, t.url, t.reason].map(cell).join(","));
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" })); a.download = "anchorline-trades.csv"; a.click();
}
function TradeLog() {
  const { openTrade } = useUi(), p = usePilot(), { trades } = p, srcName = (k: string) => srcNameOf(p, k);
  const [s, setS] = useState<"all" | "open" | "closed">("all"), [src, setSrc] = useState(""), [evt, setEvt] = useState(""), [q, setQ] = useState(""), [sort, setSort] = useState<SortKey>("entry"), [dir, setDir] = useState(1);
  const rows = useMemo(() => trades.filter((t) => (s === "all" || t.status === s) && (!src || t.src === src) && (!evt || t.etype === evt) && (!q || (t.ticker + t.company).toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => { const g = (t: typeof a) => (sort === "entry" ? t.entryTs : t[sort]); const va = g(a), vb = g(b); return (va > vb ? 1 : va < vb ? -1 : 0) * dir; }), [trades, s, src, evt, q, sort, dir]);
  const th = (k: SortKey, l: string, r = false) => <th className={r ? "r" : ""} onClick={() => { setDir(sort === k ? -dir : 1); setSort(k); }} aria-sort={sort === k ? (dir === 1 ? "ascending" : "descending") : "none"}>{l}{sort === k ? (dir === 1 ? " ▲" : " ▼") : ""}</th>;
  return <>
    <div className="filters"><Seg label="Status" opts={[["all", "All"], ["open", "Open"], ["closed", "Closed"]]} value={s} onChange={setS} />
      <select aria-label="Source" value={src} onChange={(e) => setSrc(e.target.value)}><option value="">All sources</option>{[...new Set(trades.map((t) => t.src))].map((k) => <option key={k} value={k}>{srcName(k)}</option>)}</select>
      <select aria-label="Event type" value={evt} onChange={(e) => setEvt(e.target.value)}><option value="">All event types</option>{[...new Set(trades.map((t) => t.etype))].sort().map((e) => <option key={e}>{e}</option>)}</select>
      <input type="search" aria-label="Search" placeholder="Search ticker or company" value={q} onChange={(e) => setQ(e.target.value)} /><span className="muted small">{rows.length} of {trades.length} trades</span>
      <button type="button" className="linkbtn small" onClick={() => csv(rows)} disabled={!rows.length}>Export CSV</button></div>
    {trades.length ? <div className="tblwrap"><table className="tbl" data-testid="trades-table"><thead><tr>{th("id", "Trade")}{th("ticker", "Stock")}{th("event", "News event")}{th("src", "Source")}{th("entry", "Bought (IST)")}{th("weight", "Size", true)}{th("pnl", "P&L", true)}{th("excess", "vs SPY", true)}{th("status", "Status / exit")}</tr></thead>
      <tbody>{rows.map((t) => <tr key={t.id} data-testid={`trade-${t.id}`} tabIndex={0} onClick={() => openTrade(t.id)} onKeyDown={(e) => e.key === "Enter" && openTrade(t.id)}>
        <td className="mono tid">{t.id}</td><td><span className="t">{t.ticker}</span><div className="muted small">{t.company}</div></td><td>{t.event}<div className="muted small">{t.etype}</div></td><td className="small">{srcName(t.src)}</td><td className="num small">{t.entryT}</td><td className="r num">{t.weight.toFixed(1)}%</td>
        <td className={`r num ${cls(t.pnl)}`}>{sgnUsd(t.pnl)}<div className="small">{pct(t.pct)}</div></td><td className={`r num ${cls(t.excess)}`}>{pct(t.excess)}</td>
        <td className="small">{t.open ? <Chip kind="wait">Open</Chip> : <Chip kind={t.excess > 0 ? "ok" : "bad"}>Closed</Chip>}<div className="muted" style={{ marginTop: 3 }}>{t.exitNote}</div></td></tr>)}</tbody></table>
      {!rows.length && <p className="muted" style={{ padding: 14, margin: 0 }}>No trades match these filters.</p>}</div>
      : <Empty title="No trades yet">Each trade appears here with its client order id, written reason and news link the moment Alpaca reports the fill.</Empty>}
  </>;
}

/* ---------- News & decisions ---------- */
function NewsList() {
  const p = usePilot(), { news: NEWS } = p, srcName = (k: string) => srcNameOf(p, k), { newsWhy, setNewsWhy } = useUi();
  const [v, setV] = useState(""), [q, setQ] = useState("");
  const shown = NEWS.filter((n) => (!v || n[3] === v) && (!newsWhy || whyOf(n[4].split(" · ")[0]) === newsWhy) && (!q || (n[1] + n[4]).toLowerCase().includes(q.toLowerCase())));
  return <>
    <div className="filters"><input type="search" aria-label="Search headlines" placeholder="Search headline or ticker" value={q} onChange={(e) => setQ(e.target.value)} />
      <select aria-label="Verdict" value={v} onChange={(e) => setV(e.target.value)}><option value="">All verdicts</option>{[...new Set(NEWS.map((n) => n[3]))].map((x) => <option key={x}>{x}</option>)}</select>
      {newsWhy && <><Chip kind="warnc">Reason: {newsWhy}</Chip><button className="linkbtn small" onClick={() => setNewsWhy("")}>Clear ✕</button></>}<span className="muted small">{shown.length} of {NEWS.length}{p.newsTotal > NEWS.length && ` latest · ${p.newsTotal.toLocaleString("en-US")} read in all`}</span></div>
    {NEWS.length ? <div className="tblwrap"><table className="tbl small"><thead><tr><th>Time (IST)</th><th>Headline</th><th>Source</th><th>Verdict</th></tr></thead><tbody>
      {shown.slice(0, 150).map((n) => <tr key={n[0] + n[1]} style={{ cursor: "default" }}><td className="num small">{n[0]}</td><td>{n[1]}</td><td className="small">{srcName(n[2])}</td><td><Chip kind={n[3] === "traded" ? "ok" : n[3] === "queued" ? "wait" : n[3] === "context" ? "warnc" : "bad"}>{n[3]}</Chip><div className="mono muted" style={{ marginTop: 3 }}>{n[4]}</div></td></tr>)}</tbody></table>
      {!shown.length && <p className="muted" style={{ padding: 14, margin: 0 }}>No items match these filters.</p>}</div> : <Empty title="No news assessed yet">The feed fills as the news job runs every 5 minutes.</Empty>}
  </>;
}
function WhySide() {
  const p = usePilot(), { newsWhy, setNewsWhy } = useUi();
  return <>
    <div><h4>Why items were skipped</h4>{p.why.length ? <HBars aria="Skipped items by reason" selected={newsWhy || null} onSelect={(id) => setNewsWhy(newsWhy === id ? "" : id)} rows={[...p.why].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([l, n]) => ({ id: l, label: l, value: n, tip: <>{n} items · click to filter the list</> }))} /> : <p className="muted small" style={{ margin: 0 }}>No skipped items yet.</p>}</div>
    <div className="callout"><b>Quiet-day rule.</b> A trade needs a specific, verified news event, a score of at least 0.62 (0.50 if behind pace, at smaller size) and every risk check passing. If nothing qualifies, the evening report says so and lists the top rejected items.</div>
  </>;
}

/* ---------- Sources & learning ---------- */
function TrustMain() {
  const p = usePilot(), SOURCES = p.sources, top = [...SOURCES].sort((a, b) => b.right + b.wrong - (a.right + a.wrong)).slice(0, 3), colors = ["var(--c1)", "var(--c2)", "var(--c3)"];
  if (!SOURCES.length) return <Empty title="No sources yet" />;
  return <>
    <div className="legend">{top.map((s, i) => <span key={s.k}><i style={{ background: colors[i] }} />{s.name}</span>)}</div>
    <LineChart aria="Source trust over the pilot" h={300} yfmt={(v) => v.toFixed(2)} labels={p.trustLabels} ticks={p.trustTicks} series={top.map((s, i) => ({ name: s.name, values: s.hist, color: colors[i], label: s.short }))} />
  </>;
}
function TrustSide() {
  const { learn: LEARN } = usePilot();
  return <>
    <div><h4>Latest learning updates</h4><ul className="timeline">{!LEARN.length && <li className="muted">No trade has closed yet, so nothing has been learned.</li>}{LEARN.slice(0, 5).map((u) => <li key={u.id}><span className="muted">{u.exitT} IST</span><br />{u.srcShort} {u.before.toFixed(2)} → <b>{u.after.toFixed(2)}</b> ({u.ticker} {u.excess > 0 ? "beat" : "trailed"} SPY by {Math.abs(u.excess).toFixed(1)} pts){u.after < 0.35 && u.before >= 0.35 && <> · <b>now muted</b></>}</li>)}</ul></div>
    <Guide title="How trust works"><ul><li>Each source starts from a stated <b>prior</b>, worth ten trades of evidence.</li><li>When a trade closes: <b>+1 right</b> if the stock beat the S&amp;P 500 over the hold, otherwise <b>+1 wrong</b>.</li><li>The line moves only on closed trades, so it is flat until the first one finishes.</li></ul></Guide>
  </>;
}
function SourcesTable() {
  const { sources: SOURCES } = usePilot();
  return <div className="tblwrap"><table className="tbl"><thead><tr><th>Source</th><th className="r">Prior</th><th className="r">Trades</th><th className="r">Right / wrong</th><th>Trust now</th><th>Trend</th></tr></thead><tbody>
    {SOURCES.map((s) => { const now = s.trust, muted = now < 0.35; return <tr key={s.k} style={{ cursor: "default" }}><td><b>{s.name}</b>{muted && <> <Chip kind="warnc">muted: needs a second source</Chip></>}<div className="small muted">{s.why}</div></td><td className="r num">{s.prior.toFixed(2)}</td><td className="r num">{s.right + s.wrong}</td><td className="r num">{s.right} / {s.wrong}</td>
      <td style={{ minWidth: 170 }}><div className="row"><div className="track" style={{ flex: 1 }}><div className="fill" style={{ width: `${now * 100}%` }} /></div><b className="num">{now.toFixed(2)}</b> <span className={`${now >= s.prior ? "up" : "down"} small`}>{now >= s.prior ? "▲" : "▼"}</span></div></td><td><Spark vals={s.hist} /></td></tr>; })}</tbody></table></div>;
}

/* ---------- Rules & emails ---------- */
export function ReportPreview({ body, title }: { body: string; title: string }) {
  return <><h3 style={{ margin: "0 0 8px" }}>{title}</h3><div className="mail">{body || "(empty)"}</div></>;
}
function RulesMain() {
  const { conds: CONDS, conditionsVersion, conditionsSince } = usePilot();
  return <><div className="spread" style={{ marginBottom: 10 }}><b>Conditions in force · v{conditionsVersion}</b><Chip>since {conditionsSince}</Chip></div>
    <div className="tblwrap"><table className="tbl small plain"><tbody>{!CONDS.length && <tr><td className="muted">No conditions row yet.</td></tr>}{CONDS.map(([k, a, b]) => <tr key={k} style={{ cursor: "default" }}><td className="muted" style={{ width: "42%" }}>{k}</td><td>{b ? <><span className="diff-old">{a}</span> → <span className="diff-new">{b}</span></> : a}</td></tr>)}</tbody></table></div></>;
}
function RulesSide() {
  const { versions: VERSIONS, consti } = usePilot();
  return <>
    <div><h4>Version history</h4><ul className="timeline">{!VERSIONS.length && <li className="muted">No versions.</li>}{VERSIONS.map(([t, x]) => <li key={t}><b>{t}</b><br /><span className="muted">{x}</span></li>)}</ul></div>
    <div><h4>Constitution (cannot be changed by email)</h4><div className="row" style={{ flexWrap: "wrap", gap: 6 }}>{consti.map((x) => <span key={x} className="chip ok wrap">{x}</span>)}</div></div>
  </>;
}
function InboxMain() {
  const { modal } = useUi(), { inbox: INBOX } = usePilot();
  const check = (c: string) => (c === "ok" ? <Chip kind="ok">Authorised, verified</Chip> : c === "warn" ? <Chip kind="warnc">From matches, not verified</Chip> : c === "bad" ? <Chip kind="bad">Not authorised</Chip> : <Chip>Unknown sender</Chip>);
  return <div className="tblwrap"><table className="tbl"><thead><tr><th>Received (IST)</th><th>From</th><th>Sender check</th><th>Read as</th><th>What the system did</th></tr></thead><tbody>
    {!INBOX.length && <tr><td colSpan={5} className="muted">No email received yet. Karthik&apos;s one condition change will appear here, with the reply the system sent.</td></tr>}
    {INBOX.map((m) => <tr key={m.t} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.click()} onClick={() => modal(<><h3 style={{ margin: "0 0 4px" }}>Email received {m.t} IST</h3><div className="small muted">From {m.from}</div><div className="sect"><h4>Message</h4><div className="mail">{m.body}</div></div><div className="sect"><h4>Read as</h4>{m.as} · {m.did}</div><div className="sect"><h4>Reply sent</h4><div className="mail">{m.reply}</div></div></>)}>
      <td className="num small">{m.t}</td><td className="small mono">{m.from}</td><td>{check(m.check)}</td><td className="small">{m.as}</td><td className="small">{m.did}</td></tr>)}</tbody></table></div>;
}
function ReportsSide() {
  const { modal } = useUi(), { reports: REPORTS } = usePilot();
  return <><div><h4>Evening reports sent</h4>{!REPORTS.length && <p className="small muted" style={{ margin: 0 }}>No report sent yet. The first goes out at 19:30 IST.</p>}
    {REPORTS.map((r) => <div key={r.d} className="small" style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}><b>{r.d}</b> · {r.x}<div className="muted"><span className="num">{r.t}</span> · <button className="linkbtn" onClick={() => modal(<ReportPreview title={`Evening report · ${r.d}`} body={r.body} />)}>preview</button></div></div>)}</div>
    <Guide title="Who can change a rule"><ul><li>Only the authorised sender, and only if the mail passes DMARC or a DKIM check for that domain.</li><li>Any change needs a quote from the email; limits are clamped to the constitution.</li></ul></Guide></>;
}

/* ---------- Costs & health ---------- */
function CostMain() {
  const { cost: COST } = usePilot();
  if (!COST.length) return <Empty title="No AI calls recorded yet">The cost per day appears here as the system reads its first headlines.</Empty>;
  return <Columns aria="Daily running cost in US dollars" h={300} yfmt={(v) => `$${v.toFixed(2)}`} valFmt={(_, t) => `$${t.toFixed(2)}`}
    keys={[{ key: "news", label: "Reading news", color: "var(--c1)" }, { key: "reason", label: "Writing reasons", color: "var(--c2)" }, { key: "email", label: "Reading email", color: "var(--c3)" }]}
    cols={COST.map((c) => ({ id: c.d, label: c.d, parts: [{ key: "news", value: c.news }, { key: "reason", value: c.reason }, { key: "email", value: c.email }], tip: <><b>{c.d}</b><br />Reading news <b>${c.news.toFixed(2)}</b><br />Writing reasons <b>${c.reason.toFixed(2)}</b><br />Reading email <b>${c.email.toFixed(2)}</b><br />Total <b>${(c.news + c.reason + c.email).toFixed(2)}</b></> }))} />;
}
function CostSide() {
  const p = usePilot(), { cost: COST, budget } = p, { closed } = derive(p), tot = COST.reduce((a, c) => a + c.news + c.reason + c.email, 0);
  return <>
    <div className="tiles" style={{ gridTemplateColumns: "1fr 1fr" }}>
      <Kpi lab="Pilot cost so far" val={usd2(tot)} note="AI calls only" /><Kpi lab="Per completed trade" val={closed.length ? usd2(tot / closed.length) : "n/a"} note={`${closed.length} completed`} />
      <Kpi lab="AI calls today" val={budget.calls} note={budget.tokens} /><Kpi lab="Budget used today" val={`${Math.round((budget.todayUsd / budget.perDay) * 100)}%`} note={`${usd2(budget.todayUsd)} of ${usd2(budget.perDay)} hard stop`} /></div>
    <Guide><ul><li>The column for each day is stacked by what the AI was doing.</li><li>A hard daily budget stops AI calls if it is ever reached; entries then fail closed.</li><li>* marks today, still counting. Prices come from the model&apos;s published per-token rates.</li></ul></Guide>
  </>;
}
function JobsMain() {
  const { jobs: JOBS } = usePilot();
  return <div className="tblwrap"><table className="tbl small"><thead><tr><th>Job</th><th>Schedule</th><th>Last run (IST)</th><th className="r">Took</th><th>Result</th></tr></thead><tbody>
    {JOBS.map((j) => <tr key={j[0]} style={{ cursor: "default" }}><td className="mono">{j[0]}</td><td className="small">{j[1]}</td><td className="num small">{j[2]}</td><td className="r num small">{j[3]}</td><td className="small"><Chip kind={j[4].startsWith("ok") ? "ok" : j[4] === "waiting" || j[4] === "running" || j[4] === "skipped" ? "wait" : "bad"}>{j[4]}</Chip> <span className="muted">{j[5]}</span></td></tr>)}</tbody></table></div>;
}
function HealthSide() {
  const { audit, jobs } = usePilot(), tick = jobs.find((j) => j[0] === "tick");
  return <>
    <div><h4>Independent auditor</h4>{!audit.length && <p className="small muted" style={{ margin: 0 }}>The auditor has not run yet.</p>}{audit.map(([x, st]) => <div key={x} style={{ margin: "6px 0" }}><Chip kind={st}>{x}</Chip></div>)}</div>
    <div><h4>Heartbeat</h4><div className="small">Last scheduler tick: <b className="num">{tick?.[2] ?? "—"}</b><div className="muted">The scheduler calls the system every minute; each job runs once per time slot.</div></div></div>
  </>;
}
