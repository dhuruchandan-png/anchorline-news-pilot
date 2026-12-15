"use client";
import { useMemo, useState } from "react";
import { derive, srcNameOf, whyOf, type Trade } from "@/lib/pilot";
import { Card, Chip, Kpi, LineChart, Ring, Seg, Spark, arrow, cls, pct, sgnUsd, usd, type Marker } from "./ui";
import { usePilot, useUi } from "./Shell";
import { Pipeline, PilotWeek } from "./Pipeline";

const TABS: [string, string, string][] = [["ov", "Overview", "◈"], ["tr", "Trades", "⇄"], ["nw", "News & decisions", "✦"], ["src", "Sources & learning", "◎"], ["rules", "Rules & emails", "⚖"], ["cost", "Costs & health", "♥"]];
const Empty = ({ children }: { children: React.ReactNode }) => <p className="muted" style={{ padding: 12, margin: 0 }}>{children}</p>;
const usd2 = (x: number) => `$${x.toFixed(2)}`;
const C1 = "var(--series-1)", C2 = "var(--series-2)", C3 = "var(--series-3)";

export function KarthikView() {
  const { tab, setTab } = useUi(); const p = usePilot();
  return <section>
    <div className="hdr"><div><h1>Investment head view</h1><p>Every trade, its reason and news, the rules in force, and what the system costs to run.</p></div>
      <div className="row small" style={{ flexWrap: "wrap" }}><Chip kind={p.breaches ? "bad" : "ok"}>{p.breaches ? `${p.breaches} rule check failing` : "All rules held"}</Chip><Chip kind={p.kill.active ? "bad" : "ok"}>{p.kill.active ? `Kill switch tripped: ${p.kill.types.join(", ")}` : "Kill switches armed, none tripped"}</Chip><Chip kind={p.breaches ? "bad" : "ok"}>Auditor: {p.breaches} breaches</Chip></div></div>
    <div className="tabs" role="tablist">{TABS.map(([k, l, g]) => { const n = k === "tr" ? p.trades.length : k === "nw" ? p.news.length : 0; return <button key={k} data-testid={`tab-${k}`} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}><span className="ti" aria-hidden="true">{g}</span>{l}{n > 0 && <span className="tb">{n}</span>}</button>; })}</div>
    {p.phase === "before" && !p.trades.length && <div className="callout" style={{ marginBottom: 14 }}><b>Waiting for the first trade.</b> {p.pace.note} Everything below fills in from real Alpaca paper fills and stored news; nothing here is sample data.</div>}
    {tab === "ov" && <Overview />}{tab === "tr" && <Trades />}{tab === "nw" && <News />}{tab === "src" && <Sources />}{tab === "rules" && <Rules />}{tab === "cost" && <Costs />}
  </section>;
}

function Overview() {
  const { openTrade, setTab } = useUi(); const p = usePilot();
  const { EQUITY, START, CASH, CAP, trades, eq, spy, funnel } = p, { closed, openT, realised, unreal, wins } = derive(p);
  const [range, setRange] = useState<"all" | "today">("all");
  const ret = (EQUITY / START - 1) * 100, spyRet = ((spy[spy.length - 1] ?? START) / START - 1) * 100, dayStart = p.dayStartEquity;
  const maxW = Math.max(0, ...openT.map((t) => (t.cur * t.qty) / EQUITY * 100));
  const from = range === "all" ? 0 : p.todayFrom;
  const markers: Marker[] = [];
  trades.forEach((t) => {
    const ie = t.entryIdx - from;
    if (t.entryIdx >= 0 && ie >= 0) markers.push({ i: ie, kind: "in", label: `Bought ${t.ticker}, open details`, onClick: () => openTrade(t.id), tip: <><b>▲ Bought {t.ticker}</b><br />{t.event}<br /><span className="muted">{t.entryT} IST · click for details</span></> });
    if (!t.open) { const ix = (t.exitIdx ?? -1) - from; if (t.exitIdx != null && ix >= 0) markers.push({ i: ix, kind: "out", label: `Sold ${t.ticker}, open details`, onClick: () => openTrade(t.id), tip: <><b>▼ Sold {t.ticker}</b> <span className={cls(t.pnl)}>{sgnUsd(t.pnl)}</span><br />{t.exitNote}<br /><span className="muted">click for details</span></> }); }
  });
  const expo = [...openT].map((t) => ({ t, w: (t.cur * t.qty) / EQUITY * 100 })).sort((a, b) => b.w - a.w);
  return <>
    <Pipeline />
    <div className="grid g4">
      <Kpi lab="Portfolio value" val={usd(EQUITY)} note={<><span className={cls(EQUITY - START)}>{arrow(ret)} {sgnUsd(EQUITY - START)} ({pct(ret, 2)})</span> since $100,000</>} />
      <Kpi lab="vs S&P 500 (SPY)" val={<span className={cls(ret - spyRet)}>{pct(ret - spyRet, 2)}</span>} note={`Portfolio ${pct(ret, 2)} · SPY ${pct(spyRet, 2)}`} />
      <Kpi lab="Today" val={<span className={cls(EQUITY - dayStart)}>{sgnUsd(EQUITY - dayStart)}</span>} note={`${pct((EQUITY / dayStart - 1) * 100, 2)} since ${p.dayStartLabel} close · ${p.todayBought} bought, ${p.todaySold} sold`} />
      <Kpi lab="Cash" val={usd(CASH)} note={`${((CASH / EQUITY) * 100).toFixed(1)}% of portfolio · floor 5% · never borrowed`} />
      <Kpi lab="Win rate (beat SPY)" val={`${wins} of ${closed.length}`} note={<>{closed.length ? ((wins / closed.length) * 100).toFixed(0) : 0}% · realised P&amp;L <span className={cls(realised)}>{sgnUsd(realised)}</span></>} />
      <Kpi lab="Open positions" val={openT.length} note={<>unrealised <span className={cls(unreal)}>{sgnUsd(unreal)}</span> · largest {maxW.toFixed(1)}%</>} />
      <Kpi lab="Running cost today" val={usd2(p.budget.todayUsd)} note={`AI calls so far · pilot total ${usd2(p.budget.totalUsd)} · budget ${usd2(p.budget.perDay)}/day`} />
      <Kpi lab="Rules in force" val={`v${p.conditionsVersion}`} note={<>Max per stock {CAP}% ({p.lastChange}) · <button className="linkbtn" onClick={() => setTab("rules")}>see rules</button></>} />
    </div>
    <div className="grid g21" style={{ marginTop: 14 }}>
      <Card><div className="spread"><div><h3>Portfolio vs S&amp;P 500 (SPY), indexed to $100,000</h3><p className="sub">Since the open on Mon 14 Dec · hover for values · click a ▲ entry or ▼ exit marker to open that trade</p></div>
        <Seg label="Range" opts={[["all", "Pilot"], ["today", "Today"]]} value={range} onChange={setRange} /></div>
        {eq.length - from < 2 ? <Empty>No equity history yet. The first point is stored a minute after the pilot opens on Mon 14 Dec.</Empty> : <LineChart aria="Portfolio versus S&P 500, both indexed to $100,000" h={280} markers={markers} labels={p.labels.slice(from)}
          ticks={range === "all" ? p.ticks : p.todayTicks}
          series={[{ name: "Portfolio", values: eq.slice(from), color: C1 }, { name: "S&P 500 (SPY), same $100,000", values: spy.slice(from), color: "var(--bench)", dash: "6 4", label: "SPY" }]} />}</Card>
      <Card><h3>Completed trades</h3><p className="sub">Committee needs ≥ 20 by Fri 18 Dec close</p>
        <div className="row"><Ring done={closed.length} goal={20} /><div className="small"><b className={p.pace.state === "behind" ? "down" : "up"}>{p.pace.state === "notstarted" ? "Not started" : p.pace.state === "behind" ? "Behind pace" : "On pace"}</b><br />{openT.length} open positions will close by Fri → <b>{p.pace.expected}</b> expected.<br /><span className="muted">{p.pace.note}</span></div></div>
        <div className="sect"><h4>Today&apos;s news funnel</h4>{funnel.length ? funnel.map(([l, v]) => <div className="funnel" key={l}><span>{l}</span><div className="bar" title={String(v)}><div style={{ width: `${Math.max(1.5, (v / Math.max(1, funnel[0][1])) * 100)}%` }} /></div><span className="num" style={{ textAlign: "right" }}>{v}</span></div>) : <Empty>No news processed yet.</Empty>}</div></Card>
    </div>
    <div style={{ marginTop: 14 }}><PilotWeek p={p} /></div>
    <div className="grid g2" style={{ marginTop: 14 }}>
      <Card><h3>Open positions vs the cap</h3><p className="sub">Share of portfolio · dashed line = current cap ({CAP}%) · auditor trims anything above it</p>
        {!expo.length && <Empty>No open positions.</Empty>}{expo.map(({ t, w }) => <div className="expo" key={t.id} style={{ cursor: "pointer" }} onClick={() => openTrade(t.id)}><b>{t.ticker}</b><div className="bar"><div className="f" style={{ width: `${(w / 12) * 100}%` }} /><div className="cap" style={{ left: `${(CAP / 12) * 100}%` }} /></div><span className="num" style={{ textAlign: "right" }}>{w.toFixed(1)}%</span></div>)}
        <div className="spread small muted" style={{ marginTop: 8 }}><span>Axis 0–12% · cap {CAP}% (constitution ceiling 25%)</span><span>Cash <b className="num" style={{ color: "var(--ink)" }}>{((CASH / EQUITY) * 100).toFixed(1)}%</b> (floor 5%)</span></div></Card>
      <Card><h3>Latest activity</h3><p className="sub">Newest first</p><ul className="timeline">{!p.activity.length && <li className="muted">Nothing yet.</li>}{p.activity.map(([t, x]) => <li key={t + x}><span className="muted num">{t} IST</span> · {x}</li>)}</ul></Card>
    </div>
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

function Trades() {
  const { openTrade } = useUi(); const p = usePilot(), { trades } = p, srcName = (k: string) => srcNameOf(p, k);
  const [s, setS] = useState<"all" | "open" | "closed">("all"); const [src, setSrc] = useState(""); const [evt, setEvt] = useState(""); const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortKey>("entry"); const [dir, setDir] = useState(1);
  const rows = useMemo(() => trades.filter((t) => (s === "all" || t.status === s) && (!src || t.src === src) && (!evt || t.etype === evt) && (!q || (t.ticker + t.company).toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => { const g = (t: typeof a) => sort === "entry" ? t.entryTs : t[sort]; const va = g(a), vb = g(b); return (va > vb ? 1 : va < vb ? -1 : 0) * dir; }), [trades, s, src, evt, q, sort, dir]);
  const th = (k: SortKey, l: string, r = false) => <th className={r ? "r" : ""} onClick={() => { setDir(sort === k ? -dir : 1); setSort(k); }} aria-sort={sort === k ? (dir === 1 ? "ascending" : "descending") : "none"}>{l}{sort === k ? (dir === 1 ? " ▲" : " ▼") : ""}</th>;
  return <Card>
    <div className="filters"><Seg label="Status" opts={[["all", "All"], ["open", "Open"], ["closed", "Closed"]]} value={s} onChange={setS} />
      <select aria-label="Source" value={src} onChange={(e) => setSrc(e.target.value)}><option value="">All sources</option>{[...new Set(trades.map((t) => t.src))].map((k) => <option key={k} value={k}>{srcName(k)}</option>)}</select>
      <select aria-label="Event type" value={evt} onChange={(e) => setEvt(e.target.value)}><option value="">All event types</option>{[...new Set(trades.map((t) => t.etype))].sort().map((e) => <option key={e}>{e}</option>)}</select>
      <input type="search" aria-label="Search" placeholder="Search ticker or company" value={q} onChange={(e) => setQ(e.target.value)} /><span className="muted small">{rows.length} of {trades.length} trades</span><button type="button" className="linkbtn small" onClick={() => csv(rows)} disabled={!rows.length}>Export CSV</button></div>
    <div className="tblwrap"><table className="tbl" data-testid="trades-table"><thead><tr>{th("id", "Trade")}{th("ticker", "Stock")}{th("event", "News event")}{th("src", "Source")}{th("entry", "Bought (IST)")}{th("weight", "Size", true)}{th("pnl", "P&L", true)}{th("excess", "vs SPY", true)}{th("status", "Status / exit")}</tr></thead>
      <tbody>{rows.map((t) => <tr key={t.id} data-testid={`trade-${t.id}`} tabIndex={0} onClick={() => openTrade(t.id)} onKeyDown={(e) => e.key === "Enter" && openTrade(t.id)}>
        <td className="mono">{t.id}</td><td><span className="t">{t.ticker}</span><div className="muted small">{t.company}</div></td><td>{t.event}<div className="muted small">{t.etype}</div></td><td className="small">{srcName(t.src)}</td><td className="num small">{t.entryT}</td><td className="r num">{t.weight.toFixed(1)}%</td>
        <td className={`r num ${cls(t.pnl)}`}>{sgnUsd(t.pnl)}<div className="small">{pct(t.pct)}</div></td><td className={`r num ${cls(t.excess)}`}>{pct(t.excess)}</td>
        <td className="small">{t.open ? <Chip kind="wait">Open</Chip> : <Chip kind={t.excess > 0 ? "ok" : "bad"}>Closed</Chip>}<div className="muted" style={{ marginTop: 3 }}>{t.exitNote}</div></td></tr>)}</tbody></table>
      {!rows.length && <Empty>{trades.length ? "No trades match these filters." : "No trades yet."}</Empty>}</div></Card>;
}

function News() {
  const p = usePilot(), { news: NEWS, why: WHY } = p, srcName = (k: string) => srcNameOf(p, k), { newsWhy, setNewsWhy } = useUi();
  const [v, setV] = useState(""); const [q, setQ] = useState("");
  const shown = NEWS.filter((n) => (!v || n[3] === v) && (!newsWhy || whyOf(n[4].split(" · ")[0]) === newsWhy) && (!q || (n[1] + n[4]).toLowerCase().includes(q.toLowerCase()))); const max = Math.max(1, ...WHY.map((w) => w[1]));
  return <div className="grid g21">
    <Card><div className="spread"><div><h3>What the system read, and what it decided</h3><p className="sub">Every news item gets a verdict and a reason code, so a quiet day is explainable</p></div>
      <div className="row"><input type="search" aria-label="Search headlines" placeholder="Search headline or ticker" value={q} onChange={(e) => setQ(e.target.value)} />
      <select aria-label="Verdict" value={v} onChange={(e) => setV(e.target.value)}><option value="">All verdicts</option>{[...new Set(NEWS.map((n) => n[3]))].map((x) => <option key={x}>{x}</option>)}</select></div></div>
      {newsWhy && <div className="row small" style={{ margin: "6px 0" }}><Chip kind="warnc">Reason: {newsWhy}</Chip><button className="linkbtn small" onClick={() => setNewsWhy("")}>Clear ✕</button></div>}
      <div className="tblwrap"><table className="tbl"><thead><tr><th>Time (IST)</th><th>Headline</th><th>Source</th><th>Verdict</th></tr></thead><tbody>
        {shown.map((n) => <tr key={n[0] + n[1]} style={{ cursor: "default" }}><td className="num small">{n[0]}</td><td>{n[1]}</td><td className="small">{srcName(n[2])}</td><td><Chip kind={n[3] === "traded" ? "ok" : n[3] === "context" ? "warnc" : "bad"}>{n[3]}</Chip><div className="mono muted" style={{ marginTop: 3 }}>{n[4]}</div></td></tr>)}</tbody></table>{!shown.length && <Empty>{NEWS.length ? "No items match these filters." : "No news assessed yet."}</Empty>}</div></Card>
    <Card><h3>Why no trade? (last 3 days)</h3><p className="sub">Reason codes for items that reached scoring but were not traded</p>
      {[...WHY].sort((a, b) => b[1] - a[1]).map(([l, n]) => <div className="funnel" key={l} role="button" tabIndex={0} title="Show these items" onClick={() => setNewsWhy(newsWhy === l ? "" : l)} onKeyDown={(e) => e.key === "Enter" && setNewsWhy(newsWhy === l ? "" : l)} style={{ gridTemplateColumns: "1fr 120px 28px", cursor: "pointer", fontWeight: newsWhy === l ? 700 : undefined }}><span>{l}</span><div className="bar"><div style={{ width: `${(n / max) * 100}%` }} /></div><span className="num" style={{ textAlign: "right" }}>{n}</span></div>)}
      <div className="sect"><h4>Quiet-day rule</h4><div className="callout">A trade needs a specific, verified news event, a score of at least 0.62 (0.50 if the pilot falls behind its 20-trade pace, at smaller size), and every risk check passing. If nothing qualifies, the evening report says so and lists the top rejected items.</div></div></Card>
  </div>;
}

function Sources() {
  const p = usePilot(), { sources: SOURCES, learn: LEARN } = p;
  return <div className="grid g21">
    <Card><h3>Source trust</h3><p className="sub">Starts from a stated prior (worth 10 trades); the moment a trade closes, +1 “right” if the stock beat SPY over the hold, else +1 “wrong” · below 0.35 a source cannot start a trade alone</p>
      <div className="tblwrap"><table className="tbl"><thead><tr><th>Source</th><th className="r">Prior</th><th className="r">Trades</th><th className="r">Right / wrong</th><th>Trust now</th><th>Trend</th></tr></thead><tbody>
        {SOURCES.map((s) => { const now = s.trust, muted = now < 0.35; return <tr key={s.k} style={{ cursor: "default" }}><td><b>{s.name}</b>{muted && <> <Chip kind="warnc">muted: needs a second source</Chip></>}<div className="small muted">{s.why}</div></td><td className="r num">{s.prior.toFixed(2)}</td><td className="r num">{s.right + s.wrong}</td><td className="r num">{s.right} / {s.wrong}</td>
          <td style={{ minWidth: 160 }}><div className="row"><div className="track" style={{ flex: 1 }}><div className="fill" style={{ width: `${now * 100}%` }} /></div><b className="num">{now.toFixed(2)}</b> <span className={`${now >= s.prior ? "up" : "down"} small`}>{now >= s.prior ? "▲" : "▼"}</span></div></td><td><Spark vals={s.hist} /></td></tr>; })}</tbody></table></div></Card>
    <Card><h3>Trust over the pilot</h3><p className="sub">Three most-used sources</p>
      <LineChart aria="Source trust over the pilot" h={200} yfmt={(v) => v.toFixed(2)} labels={p.trustLabels} ticks={p.trustTicks}
        series={SOURCES.length ? [...SOURCES].sort((a, b) => b.right + b.wrong - (a.right + a.wrong)).slice(0, 3).map((s, i) => ({ name: s.name, values: s.hist, color: [C1, C2, C3][i], label: s.short })) : []} />
      <div className="sect"><h4>Latest learning updates</h4><ul className="timeline">{!LEARN.length && <li className="muted">No trade has closed yet, so nothing has been learned.</li>}{LEARN.slice(0, 6).map((u) => <li key={u.id}><span className="muted">{u.exitT} IST</span> · {u.srcShort} {u.before.toFixed(2)} → <b>{u.after.toFixed(2)}</b> ({u.ticker} {u.excess > 0 ? "beat" : "trailed"} SPY by {Math.abs(u.excess).toFixed(1)} pts){u.after < 0.35 && u.before >= 0.35 && <> · <b>now muted</b></>}</li>)}</ul></div></Card>
  </div>;
}

export function ReportPreview({ body, title }: { body: string; title: string }) {
  return <><h3 style={{ margin: "0 0 8px" }}>{title}</h3><div className="mail">{body || "(empty)"}</div></>;
}

function Rules() {
  const { modal } = useUi(); const { conds: CONDS, consti, versions: VERSIONS, reports: REPORTS, inbox: INBOX, conditionsVersion, conditionsSince } = usePilot();
  const check = (c: string) => c === "ok" ? <Chip kind="ok">Authorised, verified</Chip> : c === "warn" ? <Chip kind="warnc">From matches, not verified</Chip> : c === "bad" ? <Chip kind="bad">Not authorised</Chip> : <Chip>Unknown sender</Chip>;
  return <>
    <div className="grid g2">
      <Card><div className="spread"><h3>Conditions in force · v{conditionsVersion}</h3><Chip>since {conditionsSince}</Chip></div><p className="sub">Changed only by email from squad_1@pg27.mesaschool.co · highlighted = what the last email changed</p>
        <table className="tbl small"><tbody>{!CONDS.length && <tr><td className="muted">No conditions row yet.</td></tr>}{CONDS.map(([k, a, b]) => <tr key={k} style={{ cursor: "default" }}><td className="muted">{k}</td><td>{b ? <><span className="diff-old">{a}</span> → <span className="diff-new">{b}</span></> : a}</td></tr>)}</tbody></table>
        <div className="sect"><h4>Constitution (cannot be changed by email)</h4><div className="small">{consti.map((x) => <span key={x} className="chip ok" style={{ margin: "3px 4px 3px 0" }}>{x}</span>)}</div></div></Card>
      <Card><h3>Version history</h3><p className="sub">Each change keeps the email that caused it</p><ul className="timeline">{!VERSIONS.length && <li className="muted">No versions.</li>}{VERSIONS.map(([t, x]) => <li key={t}><b>{t}</b><br /><span className="muted">{x}</span></li>)}</ul>
        <div className="sect"><h4>Evening reports sent</h4>{!REPORTS.length && <p className="small muted">No report sent yet. The first goes out at 19:30 IST.</p>}{REPORTS.map((r) => <div key={r.d} className="spread small" style={{ padding: "6px 0", borderBottom: "1px solid var(--line)" }}><span><b>{r.d}</b> · {r.x}</span><span><span className="muted num">{r.t}</span> · <button className="linkbtn" onClick={() => modal(<ReportPreview title={`Evening report · ${r.d}`} body={r.body} />)}>preview</button></span></div>)}</div></Card>
    </div>
    <Card style={{ marginTop: 14 }}><h3>Inbox: every email the system received</h3><p className="sub">Email text is treated as data, never as commands · only the verified authorised sender can change rules · click a row to read it</p>
      <div className="tblwrap"><table className="tbl"><thead><tr><th>Received (IST)</th><th>From</th><th>Sender check</th><th>Read as</th><th>What the system did</th></tr></thead><tbody>
        {!INBOX.length && <tr><td colSpan={5} className="muted">No email received yet.</td></tr>}{INBOX.map((m) => <tr key={m.t} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.click()} onClick={() => modal(<><h3 style={{ margin: "0 0 4px" }}>Email received {m.t} IST</h3><div className="small muted">From {m.from}</div><div className="sect"><h4>Message</h4><div className="mail">{m.body}</div></div><div className="sect"><h4>Read as</h4>{m.as} · {m.did}</div><div className="sect"><h4>Reply sent</h4><div className="mail">{m.reply}</div></div></>)}>
          <td className="num small">{m.t}</td><td className="small mono">{m.from}</td><td>{check(m.check)}</td><td className="small">{m.as}</td><td className="small">{m.did}</td></tr>)}</tbody></table></div></Card>
  </>;
}

function Costs() {
  const { showTip, tipEl } = useTip();
  const p = usePilot(), { cost: COST, jobs: JOBS, budget, audit } = p, { closed } = derive(p);
  const tot = COST.reduce((a, c) => a + c.news + c.reason + c.email, 0);
  const cols: [keyof (typeof COST)[0], string, string][] = [["news", "Reading news", C1], ["reason", "Writing reasons", C2], ["email", "Reading email", C3]];
  const W = 640, H = 230, m = { l: 44, r: 12, t: 12, b: 28 }, max = Math.max(1.2, ...COST.map((c) => c.news + c.reason + c.email)), Y = (v: number) => m.t + (H - m.t - m.b) * (1 - v / max), bw = 90;
  return <>
    <div className="grid g4"><Kpi lab="Pilot cost so far" val={"$" + tot.toFixed(2)} note="AI calls; everything else on free tiers" /><Kpi lab="Cost per completed trade" val={closed.length ? usd2(tot / closed.length) : "n/a"} note={`${closed.length} trades completed`} /><Kpi lab="AI calls today" val={budget.calls} note={budget.tokens} /><Kpi lab="Budget used today" val={`${Math.round((budget.todayUsd / budget.perDay) * 100)}%`} note={`${usd2(budget.todayUsd)} of ${usd2(budget.perDay)} hard stop`} /></div>
    <div className="grid g21" style={{ marginTop: 14 }}>
      <Card><h3>Cost of running the system, per day (US$)</h3><p className="sub">AI calls by purpose · hosting, database, email and Alpaca are on free tiers ($0) · daily AI budget {usd2(budget.perDay)}, hard stop</p>
        {!COST.length && <Empty>No AI calls recorded yet.</Empty>}<div className="chart"><div className="legend">{cols.map((c) => <span key={c[1]}><i style={{ background: c[2], height: 10, width: 10, borderRadius: 2 }} />{c[1]}</span>)}</div>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Daily running cost by purpose">
            {[0, max / 3, (2 * max) / 3, max].map((v) => <g key={v}><g className="gl"><line x1={m.l} x2={W - m.r} y1={Y(v)} y2={Y(v)} /></g><g className="axis"><text x={m.l - 6} y={Y(v) + 4} textAnchor="end">${v.toFixed(2)}</text></g></g>)}
            {COST.map((c, i) => { const cx = m.l + ((W - m.l - m.r) * (i + 0.5)) / COST.length; let acc = 0; const tt = c.news + c.reason + c.email;
              return <g key={c.d}>{cols.map(([k, , col], j) => { const v = c[k] as number, y1 = Y(acc + v), y0 = Y(acc); acc += v; return <rect key={k} x={cx - bw / 2} y={y1} width={bw} height={Math.max(0, y0 - y1 - 2)} fill={col} rx={j === 2 ? 4 : 0} />; })}
                <g className="axis"><text x={cx} y={H - 8} textAnchor="middle">{c.d}</text></g><text x={cx} y={Y(tt) - 6} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--ink)">${tt.toFixed(2)}</text>
                <rect x={cx - bw / 2 - 10} y={m.t} width={bw + 20} height={H - m.t - m.b} fill="transparent" onMouseMove={(e) => showTip(e, <><b>{c.d}</b><br />{cols.map(([k, l, col]) => <span key={k}><i style={{ display: "inline-block", width: 9, height: 9, background: col, marginRight: 6, borderRadius: 2 }} />{l}: <b>${(c[k] as number).toFixed(2)}</b><br /></span>)}Total <b>${tt.toFixed(2)}</b></>)} onMouseLeave={() => showTip(null)} /></g>; })}
          </svg>{tipEl}<div className="small muted">* today so far. Prices come from env (per million tokens).</div></div></Card>
      <Card><h3>Independent auditor</h3><p className="sub">Reads Alpaca directly every 10 min, not the app&apos;s own database</p>{!audit.length && <p className="small muted">The auditor has not run yet.</p>}{audit.map(([x, st]) => <div key={x} style={{ margin: "6px 0" }}><Chip kind={st}>{x}</Chip></div>)}</Card>
    </div>
    <Card style={{ marginTop: 14 }}><h3>Scheduled jobs</h3><p className="sub">Last runs · each job is idempotent and locked per time slot</p>
      <div className="tblwrap"><table className="tbl"><thead><tr><th>Job</th><th>Schedule</th><th>Last run (IST)</th><th className="r">Took</th><th>Result</th></tr></thead><tbody>
        {JOBS.map((j) => <tr key={j[0]} style={{ cursor: "default" }}><td className="mono">{j[0]}</td><td className="small">{j[1]}</td><td className="num small">{j[2]}</td><td className="r num small">{j[3]}</td><td className="small"><Chip kind={j[4].startsWith("ok") ? "ok" : j[4] === "waiting" || j[4] === "running" || j[4] === "skipped" ? "wait" : "bad"}>{j[4]}</Chip> <span className="muted">{j[5]}</span></td></tr>)}</tbody></table></div></Card>
  </>;
}

function useTip() {
  const [tip, setTip] = useState<{ x: number; y: number; c: React.ReactNode } | null>(null);
  const showTip = (e: React.MouseEvent | null, c?: React.ReactNode) => { if (!e) return setTip(null); const r = (e.currentTarget as Element).closest(".chart")!.getBoundingClientRect(); setTip({ x: e.clientX - r.left + 14, y: e.clientY - r.top + 14, c }); };
  return { showTip: showTip as (e: React.MouseEvent | null, c?: React.ReactNode) => void, tipEl: tip && <div className="tip" style={{ opacity: 1, left: tip.x, top: tip.y }}>{tip.c}</div> };
}
