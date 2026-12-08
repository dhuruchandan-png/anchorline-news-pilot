"use client";
import { useMemo, useState } from "react";
import { ACTIVITY, CAP, CASH, COST, CONDS, CONSTITUTION_CHIPS, EQUITY, FUNNEL, INBOX, JOBS, LEARN, NEWS, REPORTS, SOURCES, START, STEPS_PER_DAY, VERSIONS, WHY, closed, eq, openT, realised, spy, srcName, trades, unreal, xLabels, N } from "@/lib/data";
import { trust as trustOf } from "@/lib/engine/learning";
import { Card, Chip, Kpi, LineChart, Ring, Seg, Spark, arrow, cls, pct, sgnUsd, usd, type Marker } from "./ui";
import { useUi } from "./Shell";

const TABS: [string, string][] = [["ov", "Overview"], ["tr", "Trades"], ["nw", "News & decisions"], ["src", "Sources & learning"], ["rules", "Rules & emails"], ["cost", "Costs & health"]];
const C1 = "var(--series-1)", C2 = "var(--series-2)", C3 = "var(--series-3)";

export function KarthikView() {
  const { tab, setTab } = useUi();
  return <section>
    <div className="hdr"><div><h1>Investment head view</h1><p>Every trade, its reason and news, the rules in force, and what the system costs to run.</p></div>
      <div className="row small" style={{ flexWrap: "wrap" }}><Chip kind="ok">All rules held</Chip><Chip kind="ok">Kill switches armed, none tripped</Chip><Chip kind="ok">Auditor: 0 breaches</Chip></div></div>
    <div className="tabs" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
    {tab === "ov" && <Overview />}{tab === "tr" && <Trades />}{tab === "nw" && <News />}{tab === "src" && <Sources />}{tab === "rules" && <Rules />}{tab === "cost" && <Costs />}
  </section>;
}

function Overview() {
  const { openTrade, setTab } = useUi();
  const [range, setRange] = useState<"all" | "today">("all");
  const ret = (EQUITY / START - 1) * 100, spyRet = (spy[N - 1] / START - 1) * 100, dayStart = eq[STEPS_PER_DAY * 2 - 1];
  const wins = closed.filter((t) => t.excess > 0).length, maxW = Math.max(...openT.map((t) => (t.cur * t.qty) / EQUITY * 100));
  const from = range === "all" ? 0 : STEPS_PER_DAY * 2;
  const markers: Marker[] = [];
  trades.forEach((t) => {
    const ie = t.d * STEPS_PER_DAY + t.s - from;
    if (ie >= 0) markers.push({ i: ie, kind: "in", label: `Bought ${t.ticker}, open details`, onClick: () => openTrade(t.id), tip: <><b>▲ Bought {t.ticker}</b><br />{t.event}<br /><span className="muted">{t.entryT} IST · click for details</span></> });
    if (!t.open) { const ix = t.xd! * STEPS_PER_DAY + t.xs! - from; if (ix >= 0) markers.push({ i: ix, kind: "out", label: `Sold ${t.ticker}, open details`, onClick: () => openTrade(t.id), tip: <><b>▼ Sold {t.ticker}</b> <span className={cls(t.pnl)}>{sgnUsd(t.pnl)}</span><br />{t.exitNote}<br /><span className="muted">click for details</span></> }); }
  });
  const expo = [...openT].map((t) => ({ t, w: (t.cur * t.qty) / EQUITY * 100 })).sort((a, b) => b.w - a.w);
  return <>
    <div className="grid g4">
      <Kpi lab="Portfolio value" val={usd(EQUITY)} note={<><span className={cls(EQUITY - START)}>{arrow(ret)} {sgnUsd(EQUITY - START)} ({pct(ret, 2)})</span> since $100,000</>} />
      <Kpi lab="vs S&P 500 (SPY)" val={<span className={cls(ret - spyRet)}>{pct(ret - spyRet, 2)}</span>} note={`Portfolio ${pct(ret, 2)} · SPY ${pct(spyRet, 2)}`} />
      <Kpi lab="Today" val={<span className={cls(EQUITY - dayStart)}>{sgnUsd(EQUITY - dayStart)}</span>} note={`${pct((EQUITY / dayStart - 1) * 100, 2)} since Tue close · ${trades.filter((t) => t.d === 2).length} bought, ${closed.filter((t) => t.xd === 2).length} sold`} />
      <Kpi lab="Cash" val={usd(CASH)} note={`${((CASH / EQUITY) * 100).toFixed(1)}% of portfolio · floor 5% · never borrowed`} />
      <Kpi lab="Win rate (beat SPY)" val={`${wins} of ${closed.length}`} note={<>{((wins / closed.length) * 100).toFixed(0)}% · realised P&amp;L <span className={cls(realised)}>{sgnUsd(realised)}</span></>} />
      <Kpi lab="Open positions" val={openT.length} note={<>unrealised <span className={cls(unreal)}>{sgnUsd(unreal)}</span> · largest {maxW.toFixed(1)}%</>} />
      <Kpi lab="Running cost today" val="$0.56" note="AI calls so far · pilot total $2.39 · budget $5.00/day" />
      <Kpi lab="Rules in force" val="v2" note={<>Max per stock 8% (Karthik, Tue 14:12 IST) · <button className="linkbtn" onClick={() => setTab("rules")}>see rules</button></>} />
    </div>
    <div className="grid g21" style={{ marginTop: 14 }}>
      <Card><div className="spread"><div><h3>Portfolio vs S&amp;P 500 (SPY), indexed to $100,000</h3><p className="sub">Since the open on Mon 14 Dec · hover for values · click a ▲ entry or ▼ exit marker to open that trade</p></div>
        <Seg label="Range" opts={[["all", "Pilot"], ["today", "Today"]]} value={range} onChange={setRange} /></div>
        <LineChart aria="Portfolio versus S&P 500, both indexed to $100,000" h={280} markers={markers} labels={xLabels.slice(from)}
          ticks={range === "all" ? [[0, "Mon 14"], [STEPS_PER_DAY, "Tue 15"], [STEPS_PER_DAY * 2, "Wed 16"]] : [[0, "20:00"], [2, "21:00"], [4, "22:00"], [6, "23:00"]]}
          series={[{ name: "Portfolio", values: eq.slice(from), color: C1 }, { name: "S&P 500 (SPY), same $100,000", values: spy.slice(from), color: "var(--bench)", dash: "6 4", label: "SPY" }]} /></Card>
      <Card><h3>Completed trades</h3><p className="sub">Committee needs ≥ 20 by Fri 18 Dec close</p>
        <div className="row"><Ring done={closed.length} goal={20} /><div className="small"><b className="up">On pace</b><br />{openT.length} open positions will close by Fri → <b>{closed.length + openT.length}</b> expected.<br /><span className="muted">Threshold stays at 0.62 while on pace.</span></div></div>
        <div className="sect"><h4>Today&apos;s news funnel</h4>{FUNNEL.map(([l, v]) => <div className="funnel" key={l}><span>{l}</span><div className="bar" title={String(v)}><div style={{ width: `${Math.max(1.5, (v / FUNNEL[0][1]) * 100)}%` }} /></div><span className="num" style={{ textAlign: "right" }}>{v}</span></div>)}</div></Card>
    </div>
    <div className="grid g2" style={{ marginTop: 14 }}>
      <Card><h3>Open positions vs the cap</h3><p className="sub">Share of portfolio · dashed line = current cap ({CAP}%, changed by Karthik on Tue) · auditor trims anything above it</p>
        {expo.map(({ t, w }) => <div className="expo" key={t.id} style={{ cursor: "pointer" }} onClick={() => openTrade(t.id)}><b>{t.ticker}</b><div className="bar"><div className="f" style={{ width: `${(w / 12) * 100}%` }} /><div className="cap" style={{ left: `${(CAP / 12) * 100}%` }} /></div><span className="num" style={{ textAlign: "right" }}>{w.toFixed(1)}%</span></div>)}
        <div className="spread small muted" style={{ marginTop: 8 }}><span>Axis 0–12% · cap {CAP}% (constitution ceiling 25%)</span><span>Cash <b className="num" style={{ color: "var(--ink)" }}>{((CASH / EQUITY) * 100).toFixed(1)}%</b> (floor 5%)</span></div></Card>
      <Card><h3>Latest activity</h3><p className="sub">Newest first</p><ul className="timeline">{ACTIVITY.map(([t, x]) => <li key={t + x}><span className="muted num">{t} IST</span> · {x}</li>)}</ul></Card>
    </div>
  </>;
}

type SortKey = "entry" | "ticker" | "event" | "src" | "weight" | "pnl" | "excess" | "status" | "id";
function Trades() {
  const { openTrade } = useUi();
  const [s, setS] = useState<"all" | "open" | "closed">("all"); const [src, setSrc] = useState(""); const [evt, setEvt] = useState(""); const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortKey>("entry"); const [dir, setDir] = useState(1);
  const rows = useMemo(() => trades.filter((t) => (s === "all" || t.status === s) && (!src || t.src === src) && (!evt || t.etype === evt) && (!q || (t.ticker + t.company).toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => { const g = (t: typeof a) => sort === "entry" ? t.d * 100 + t.s : t[sort]; const va = g(a), vb = g(b); return (va > vb ? 1 : va < vb ? -1 : 0) * dir; }), [s, src, evt, q, sort, dir]);
  const th = (k: SortKey, l: string, r = false) => <th className={r ? "r" : ""} onClick={() => { setDir(sort === k ? -dir : 1); setSort(k); }} aria-sort={sort === k ? (dir === 1 ? "ascending" : "descending") : "none"}>{l}{sort === k ? (dir === 1 ? " ▲" : " ▼") : ""}</th>;
  return <Card>
    <div className="filters"><Seg label="Status" opts={[["all", "All"], ["open", "Open"], ["closed", "Closed"]]} value={s} onChange={setS} />
      <select aria-label="Source" value={src} onChange={(e) => setSrc(e.target.value)}><option value="">All sources</option>{[...new Set(trades.map((t) => t.src))].map((k) => <option key={k} value={k}>{srcName(k)}</option>)}</select>
      <select aria-label="Event type" value={evt} onChange={(e) => setEvt(e.target.value)}><option value="">All event types</option>{[...new Set(trades.map((t) => t.etype))].sort().map((e) => <option key={e}>{e}</option>)}</select>
      <input type="search" aria-label="Search" placeholder="Search ticker or company" value={q} onChange={(e) => setQ(e.target.value)} /><span className="muted small">{rows.length} of {trades.length} trades</span></div>
    <div className="tblwrap"><table className="tbl" data-testid="trades-table"><thead><tr>{th("id", "Trade")}{th("ticker", "Stock")}{th("event", "News event")}{th("src", "Source")}{th("entry", "Bought (IST)")}{th("weight", "Size", true)}{th("pnl", "P&L", true)}{th("excess", "vs SPY", true)}{th("status", "Status / exit")}</tr></thead>
      <tbody>{rows.map((t) => <tr key={t.id} tabIndex={0} onClick={() => openTrade(t.id)} onKeyDown={(e) => e.key === "Enter" && openTrade(t.id)}>
        <td className="mono">{t.id}</td><td><span className="t">{t.ticker}</span><div className="muted small">{t.company}</div></td><td>{t.event}<div className="muted small">{t.etype}</div></td><td className="small">{srcName(t.src)}</td><td className="num small">{t.entryT}</td><td className="r num">{t.weight.toFixed(1)}%</td>
        <td className={`r num ${cls(t.pnl)}`}>{sgnUsd(t.pnl)}<div className="small">{pct(t.pct)}</div></td><td className={`r num ${cls(t.excess)}`}>{pct(t.excess)}</td>
        <td className="small">{t.open ? <Chip kind="wait">Open</Chip> : <Chip kind={t.excess > 0 ? "ok" : "bad"}>Closed</Chip>}<div className="muted" style={{ marginTop: 3 }}>{t.exitNote}</div></td></tr>)}</tbody></table>
      {!rows.length && <p className="muted" style={{ padding: 12 }}>No trades match these filters.</p>}</div></Card>;
}

function News() {
  const [v, setV] = useState(""); const max = Math.max(...WHY.map((w) => w[1]));
  return <div className="grid g21">
    <Card><div className="spread"><div><h3>What the system read, and what it decided</h3><p className="sub">Every news item gets a verdict and a reason code, so a quiet day is explainable</p></div>
      <select aria-label="Verdict" value={v} onChange={(e) => setV(e.target.value)}><option value="">All verdicts</option>{[...new Set(NEWS.map((n) => n[3]))].map((x) => <option key={x}>{x}</option>)}</select></div>
      <div className="tblwrap"><table className="tbl"><thead><tr><th>Time (IST)</th><th>Headline</th><th>Source</th><th>Verdict</th></tr></thead><tbody>
        {NEWS.filter((n) => !v || n[3] === v).map((n) => <tr key={n[0] + n[1]} style={{ cursor: "default" }}><td className="num small">Wed {n[0]}</td><td>{n[1]}</td><td className="small">{srcName(n[2])}</td><td><Chip kind={n[3] === "traded" ? "ok" : n[3] === "context" ? "warnc" : "bad"}>{n[3]}</Chip><div className="mono muted" style={{ marginTop: 3 }}>{n[4]}</div></td></tr>)}</tbody></table></div></Card>
    <Card><h3>Why no trade? (last 3 days)</h3><p className="sub">Reason codes for items that reached scoring but were not traded</p>
      {[...WHY].sort((a, b) => b[1] - a[1]).map(([l, n]) => <div className="funnel" key={l} style={{ gridTemplateColumns: "1fr 120px 28px" }}><span>{l}</span><div className="bar"><div style={{ width: `${(n / max) * 100}%` }} /></div><span className="num" style={{ textAlign: "right" }}>{n}</span></div>)}
      <div className="sect"><h4>Quiet-day rule</h4><div className="callout">A trade needs a specific, verified news event, a score of at least 0.62 (0.50 if the pilot falls behind its 20-trade pace, at smaller size), and every risk check passing. If nothing qualifies, the evening report says so and lists the top rejected items.</div></div></Card>
  </div>;
}

function Sources() {
  return <div className="grid g21">
    <Card><h3>Source trust</h3><p className="sub">Starts from a stated prior (worth 10 trades); the moment a trade closes, +1 “right” if the stock beat SPY over the hold, else +1 “wrong” · below 0.35 a source cannot start a trade alone</p>
      <div className="tblwrap"><table className="tbl"><thead><tr><th>Source</th><th className="r">Prior</th><th className="r">Trades</th><th className="r">Right / wrong</th><th>Trust now</th><th>Trend</th></tr></thead><tbody>
        {SOURCES.map((s) => { const now = trustOf(s.tr), muted = now < 0.35; return <tr key={s.k} style={{ cursor: "default" }}><td><b>{s.name}</b>{muted && <> <Chip kind="warnc">muted: needs a second source</Chip></>}<div className="small muted">{s.why}</div></td><td className="r num">{s.prior.toFixed(2)}</td><td className="r num">{s.right + s.wrong}</td><td className="r num">{s.right} / {s.wrong}</td>
          <td style={{ minWidth: 160 }}><div className="row"><div className="track" style={{ flex: 1 }}><div className="fill" style={{ width: `${now * 100}%` }} /></div><b className="num">{now.toFixed(2)}</b> <span className={`${now >= s.prior ? "up" : "down"} small`}>{now >= s.prior ? "▲" : "▼"}</span></div></td><td><Spark vals={s.hist} /></td></tr>; })}</tbody></table></div></Card>
    <Card><h3>Trust over the pilot</h3><p className="sub">Three most-used sources</p>
      <LineChart aria="Source trust over the pilot" h={200} yfmt={(v) => v.toFixed(2)} labels={["Start (prior)", "End of Mon session", "End of Tue session", "Now (Wed, live)"]} ticks={[[0, "Start"], [1, "Mon"], [2, "Tue"], [3, "Now"]]}
        series={[...SOURCES].sort((a, b) => b.right + b.wrong - (a.right + a.wrong)).slice(0, 3).map((s, i) => ({ name: s.name, values: s.hist, color: [C1, C2, C3][i], label: s.short }))} />
      <div className="sect"><h4>Latest learning updates</h4><ul className="timeline">{[...LEARN].reverse().slice(0, 6).map((u) => <li key={u.t.id}><span className="muted">{u.t.exitT} IST</span> · {u.S.short} {u.before.toFixed(2)} → <b>{u.after.toFixed(2)}</b> ({u.t.ticker} {u.t.excess > 0 ? "beat" : "trailed"} SPY by {Math.abs(u.t.excess).toFixed(1)} pts){u.after < 0.35 && u.before >= 0.35 && <> · <b>now muted</b></>}</li>)}</ul></div></Card>
  </div>;
}

export function ReportPreview() {
  return <><h3 style={{ margin: "0 0 8px" }}>Evening report (sample)</h3><div className="mail">{`Subject: Anchorline pilot · Wed 16 Dec report · 5 sold, 4 bought · 3 open

Portfolio ${usd(Math.round(EQUITY))} · ${pct((EQUITY / START - 1) * 100)} since $100,000 · SPY ${pct((spy[N - 1] / START - 1) * 100)}
Rules v2 in force (max 8% per stock since Tue 14:12 IST). No rule breaks.

SOLD since last report
• NOVA  +$640 (+8.0%)  target hit. News: FDA approval (GlobeNewswire) https://example.com/...
• HLMR  +$418 (+6.0%)  target hit. News: Q3 beat, 8-K item 2.02 https://example.com/...
• DRVN  −$208 (−3.4%)  stop hit.  News: analyst upgrade (Benzinga) https://example.com/...

BOUGHT since last report
• ALDN  170 @ $33.90 (5.8%)  positive FDA advisory vote (GlobeNewswire). Sell by Thu.

EARLIER TRADES STILL OPEN
• BRVX  +1.6%  day 3 · will be sold by 02:20 IST tonight at the latest

LEARNING
• Benzinga analyst ratings 0.36 → 0.33 (DRVN trailed SPY) · now muted: needs a second source

TONIGHT
• 2 candidates queued from pre-market news: KESS (dividend +20%), ZYPH (federal contract).
• Completed trades 9 of 20 · on pace.

Cost yesterday $1.06 (AI calls). Dashboard: https://<app>/karthik`}</div>
    <p className="small muted">On a quiet day the “BOUGHT” section reads: “Nothing bought. 214 items read; 9 reached scoring; none passed. Top 3 rejected and why: …”</p></>;
}

function Rules() {
  const { modal } = useUi();
  const check = (c: string) => c === "ok" ? <Chip kind="ok">Authorised, verified</Chip> : c === "bad" ? <Chip kind="bad">Not authorised</Chip> : <Chip>Unknown sender</Chip>;
  return <>
    <div className="grid g2">
      <Card><div className="spread"><h3>Conditions in force · v2</h3><Chip>since Tue 15 Dec 14:12 IST</Chip></div><p className="sub">Changed only by email from squad_1@pg27.mesaschool.co · highlighted = what the last email changed</p>
        <table className="tbl small"><tbody>{CONDS.map(([k, a, b]) => <tr key={k} style={{ cursor: "default" }}><td className="muted">{k}</td><td>{b ? <><span className="diff-old">{a}</span> → <span className="diff-new">{b}</span></> : a}</td></tr>)}</tbody></table>
        <div className="sect"><h4>Constitution (cannot be changed by email)</h4><div className="small">{CONSTITUTION_CHIPS.map((x) => <span key={x} className="chip ok" style={{ margin: "3px 4px 3px 0" }}>{x}</span>)}</div></div></Card>
      <Card><h3>Version history</h3><p className="sub">Each change keeps the email that caused it</p><ul className="timeline">{VERSIONS.map(([t, x]) => <li key={t}><b>{t}</b><br /><span className="muted">{x}</span></li>)}</ul>
        <div className="sect"><h4>Evening reports sent</h4>{REPORTS.map(([d, t, x]) => <div key={d} className="spread small" style={{ padding: "6px 0", borderBottom: "1px solid var(--line)" }}><span><b>{d}</b> · {x}</span><span><span className="muted num">{t} IST</span> · <button className="linkbtn" onClick={() => modal(<ReportPreview />)}>preview</button></span></div>)}</div></Card>
    </div>
    <Card style={{ marginTop: 14 }}><h3>Inbox: every email the system received</h3><p className="sub">Email text is treated as data, never as commands · only the verified authorised sender can change rules · click a row to read it</p>
      <div className="tblwrap"><table className="tbl"><thead><tr><th>Received (IST)</th><th>From</th><th>Sender check</th><th>Read as</th><th>What the system did</th></tr></thead><tbody>
        {INBOX.map((m) => <tr key={m.t} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.click()} onClick={() => modal(<><h3 style={{ margin: "0 0 4px" }}>Email received {m.t} IST</h3><div className="small muted">From {m.from}</div><div className="sect"><h4>Message</h4><div className="mail">{m.body}</div></div><div className="sect"><h4>Read as</h4>{m.as} · {m.did}</div><div className="sect"><h4>Reply sent</h4><div className="mail">{m.reply}</div></div></>)}>
          <td className="num small">{m.t}</td><td className="small mono">{m.from}</td><td>{check(m.check)}</td><td className="small">{m.as}</td><td className="small">{m.did}</td></tr>)}</tbody></table></div></Card>
  </>;
}

function Costs() {
  const { showTip, tipEl } = useTip();
  const tot = COST.reduce((a, c) => a + c.news + c.reason + c.email, 0);
  const cols: [keyof (typeof COST)[0], string, string][] = [["news", "Reading news", C1], ["reason", "Writing reasons", C2], ["email", "Reading email", C3]];
  const W = 640, H = 230, m = { l: 44, r: 12, t: 12, b: 28 }, max = 1.2, Y = (v: number) => m.t + (H - m.t - m.b) * (1 - v / max), bw = 90;
  const maxW = Math.max(...openT.map((t) => (t.cur * t.qty) / EQUITY * 100));
  const audit: [string, "ok" | "warnc"][] = [[`Largest position ${maxW.toFixed(1)}% ≤ cap ${CAP}%`, "ok"], [`Cash ${usd(Math.round(CASH))} ≥ floor; never negative`, "ok"], ["Oldest open hold: BRVX, day 3 of 3, exit order scheduled", "warnc"], ["Orders without a trade record: 0", "ok"], ["App records match Alpaca positions: 5 = 5", "ok"], ["News links that open: 19 / 19", "ok"], ["Account margin multiplier: 1 (no borrowing)", "ok"]];
  return <>
    <div className="grid g4"><Kpi lab="Pilot cost so far" val={"$" + tot.toFixed(2)} note="AI calls; everything else on free tiers" /><Kpi lab="Cost per completed trade" val={"$" + (tot / closed.length).toFixed(2)} note={`${closed.length} trades completed`} /><Kpi lab="AI calls today" val="212" note="≈ 0.41M tokens in · 0.06M out" /><Kpi lab="Budget used today" val="11%" note="$0.56 of $5.00 hard stop" /></div>
    <div className="grid g21" style={{ marginTop: 14 }}>
      <Card><h3>Cost of running the system, per day (US$)</h3><p className="sub">AI calls by purpose · hosting, database, email and Alpaca are on free tiers ($0) · daily AI budget $5.00, hard stop</p>
        <div className="chart"><div className="legend">{cols.map((c) => <span key={c[1]}><i style={{ background: c[2], height: 10, width: 10, borderRadius: 2 }} />{c[1]}</span>)}</div>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Daily running cost by purpose">
            {[0, 0.4, 0.8, 1.2].map((v) => <g key={v}><g className="gl"><line x1={m.l} x2={W - m.r} y1={Y(v)} y2={Y(v)} /></g><g className="axis"><text x={m.l - 6} y={Y(v) + 4} textAnchor="end">${v.toFixed(2)}</text></g></g>)}
            {COST.map((c, i) => { const cx = m.l + ((W - m.l - m.r) * (i + 0.5)) / COST.length; let acc = 0; const tt = c.news + c.reason + c.email;
              return <g key={c.d}>{cols.map(([k, , col], j) => { const v = c[k] as number, y1 = Y(acc + v), y0 = Y(acc); acc += v; return <rect key={k} x={cx - bw / 2} y={y1} width={bw} height={Math.max(0, y0 - y1 - 2)} fill={col} rx={j === 2 ? 4 : 0} />; })}
                <g className="axis"><text x={cx} y={H - 8} textAnchor="middle">{c.d}</text></g><text x={cx} y={Y(tt) - 6} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--ink)">${tt.toFixed(2)}</text>
                <rect x={cx - bw / 2 - 10} y={m.t} width={bw + 20} height={H - m.t - m.b} fill="transparent" onMouseMove={(e) => showTip(e, <><b>{c.d}</b><br />{cols.map(([k, l, col]) => <span key={k}><i style={{ display: "inline-block", width: 9, height: 9, background: col, marginRight: 6, borderRadius: 2 }} />{l}: <b>${(c[k] as number).toFixed(2)}</b><br /></span>)}Total <b>${tt.toFixed(2)}</b></>)} onMouseLeave={() => showTip(null)} /></g>; })}
          </svg>{tipEl}<div className="small muted">* Wed so far (13:11 ET). Prices come from env: input $0.75 / output $3.75 per million tokens.</div></div></Card>
      <Card><h3>Independent auditor</h3><p className="sub">Reads Alpaca directly every 10 min, not the app&apos;s own database</p>{audit.map(([x, s]) => <div key={x} style={{ margin: "6px 0" }}><Chip kind={s}>{x}</Chip></div>)}<div className="small muted" style={{ marginTop: 8 }}>Last audit 23:40 IST · next 23:50</div></Card>
    </div>
    <Card style={{ marginTop: 14 }}><h3>Scheduled jobs</h3><p className="sub">Last runs · each job is idempotent and locked per time slot</p>
      <div className="tblwrap"><table className="tbl"><thead><tr><th>Job</th><th>Schedule</th><th>Last run (IST)</th><th className="r">Took</th><th>Result</th></tr></thead><tbody>
        {JOBS.map((j) => <tr key={j[0]} style={{ cursor: "default" }}><td className="mono">{j[0]}</td><td className="small">{j[1]}</td><td className="num small">{j[2]}</td><td className="r num small">{j[3]}</td><td className="small"><Chip kind={j[4].startsWith("ok") ? "ok" : "bad"}>{j[4]}</Chip> <span className="muted">{j[5]}</span></td></tr>)}</tbody></table></div></Card>
  </>;
}

function useTip() {
  const [tip, setTip] = useState<{ x: number; y: number; c: React.ReactNode } | null>(null);
  const showTip = (e: React.MouseEvent | null, c?: React.ReactNode) => { if (!e) return setTip(null); const r = (e.currentTarget as Element).closest(".chart")!.getBoundingClientRect(); setTip({ x: e.clientX - r.left + 14, y: e.clientY - r.top + 14, c }); };
  return { showTip: showTip as (e: React.MouseEvent | null, c?: React.ReactNode) => void, tipEl: tip && <div className="tip" style={{ opacity: 1, left: tip.x, top: tip.y }}>{tip.c}</div> };
}
