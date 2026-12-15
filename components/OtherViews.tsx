"use client";
import { useState } from "react";
import Image from "next/image";
import { DAY_IST, FLOW } from "@/lib/data";
import { derive, type Trade } from "@/lib/pilot";
import { positionPct, returns, titles } from "@/lib/story";
import { Kpi, LineChart, Ring, Seg, arrow, cls, pct, sgnUsd, usd } from "./ui";
import { HBars } from "./Charts";
import { Deck, Empty, Guide, type Slide } from "./Deck";
import { usePilot, useUi } from "./Shell";

const Story = ({ t, label, note, onOpen }: { t: Trade; label?: string; note: string; onOpen: (id: string) => void }) =>
  <button type="button" className="storycard" onClick={() => onOpen(t.id)}><div className="spread"><span className="h">{label ? `${label}: ` : ""}{t.company}</span><span className={`num ${cls(t.pnl)}`}>{t.open ? "holding" : sgnUsd(t.pnl)}</span></div><div className="small" style={{ marginTop: 4 }}>{t.event}</div><div className="small muted" style={{ marginTop: 4 }}>{note}</div></button>;
const H = ({ children }: { children: string }) => <h4 style={{ margin: "0 0 6px", fontSize: 12, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--muted)" }}>{children}</h4>;

/* ---------- Family ---------- */
export function FamilyView({ name, share }: { name: string; share: number }) {
  const p = usePilot(), { openTrade } = useUi(), [r, setR] = useState<"all" | "today">("all");
  const { EQUITY, START, CASH, CAP, eq, trades } = p, { closed, openT } = derive(p);
  const v = EQUITY * share, st = START * share, from = r === "all" ? 0 : p.todayFrom, wins = closed.filter((t) => t.pnl > 0).length, ch = v - st;
  const recent = [...trades].sort((a, b) => b.entryTs - a.entryTs).slice(0, 6);
  const slides: Slide[] = [
    { id: "value", kicker: `${name} · Your share`, title: `${name}'s share is worth ${usd(v)}, ${ch >= 0 ? "up" : "down"} ${usd(Math.abs(ch))} since the pilot began`, sub: <>Illustrative share: 1/14 = {(share * 100).toFixed(2)}% of the portfolio, to be replaced with Anchorline&apos;s real allocation.</>,
      source: "Source: Alpaca paper account, scaled to this family's share",
      main: <><div className="muted small">Value of {name}&apos;s share today</div><div className="hero num" data-testid="fam-value">{usd(v)}</div>
        <div className="hero-sub"><span className={cls(ch)}>{arrow(ch)} {sgnUsd(ch)} ({pct((v / st - 1) * 100, 2)})</span> since the pilot began with {usd(st)}</div>
        <div style={{ margin: "18px 0 8px" }}><Seg label="Range" opts={[["all", "Since 14 Dec"], ["today", "Today"]]} value={r} onChange={setR} /></div>
        {eq.length - from < 2 ? <Empty title="The chart starts at the open">The first point is stored a minute after the US market opens (20:00 IST on Mon 14 Dec).</Empty>
          : <LineChart aria={`${name} share value`} h={250} endLabels={false} labels={p.labels.slice(from)} ticks={r === "all" ? p.ticks : p.todayTicks} series={[{ name: `${name}'s share`, values: eq.slice(from).map((x) => Math.round(x * share)), color: "var(--c1)" }]} />}</>,
      side: <><Guide><ul><li>The line is this family&apos;s share of the pilot, in dollars.</li><li>It starts at {usd(st)} and moves with the whole portfolio.</li><li>Hover the line for the value at any moment.</li></ul></Guide><div className="callout">This is a paper-trading pilot with pretend money. Nothing here is investment advice.</div></> },
    { id: "words", kicker: `${name} · In plain words`, title: closed.length ? `${wins} of ${closed.length} finished trades made money; the rest lost a little, each capped by a stop` : "The pilot has not finished a trade yet", sub: "What the system has done, and the rules that protect the money.",
      source: "Source: pilot database",
      main: <div className="grid g2">
        <div className="tile"><H>So far</H><div style={{ fontSize: 15, lineHeight: 1.65 }}>{closed.length ? <>Since Monday the pilot has finished <b>{closed.length}</b> trades: <b>{wins}</b> made money and <b>{closed.length - wins}</b> lost a little. </> : "No trade has finished yet. "}Right now money is spread across <b>{openT.length}</b> companies and <b>{((CASH / EQUITY) * 100).toFixed(0)}%</b> is kept in cash. Your family&apos;s share is {ch >= 0 ? "up" : "down"} <b className={cls(ch)}>{sgnUsd(ch)}</b>.</div></div>
        <div className="tile"><H>The rules protecting this money</H><ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7, fontSize: 15 }}><li>No single company is more than {CAP}% of the pilot.</li><li>The account never borrows money and never runs out of cash.</li><li>Every purchase is tied to a specific public news item you can open.</li><li>Every position is sold within three trading days.</li></ul></div></div>,
      side: <div className="row" style={{ gap: 16 }}><Ring done={closed.length} goal={20} /><div className="small muted">trades finished of the 20 the pilot aims for by Friday 18 Dec</div></div> },
    { id: "recent", kicker: `${name} · Recent trades`, title: recent.length ? "What the pilot did recently, each with its reason" : "Nothing traded yet: the first purchase will appear here with its reason", sub: "Newest first. Open a card for the news link.",
      source: "Source: pilot database; amounts are this family's share",
      main: <div className="grid g3">{!recent.length && <div style={{ gridColumn: "1 / -1" }}><Empty title="No trades yet">Each purchase appears here, explained in one sentence, with a link to the news behind it.</Empty></div>}{recent.map((t) => <Story key={t.id} t={{ ...t, pnl: t.pnl * share }} onOpen={openTrade} note={t.open ? "Will be sold by " + (t.exitNote.split("by ")[1] ?? "Friday") : t.exitNote} />)}</div> },
  ];
  return <Deck slides={slides} />;
}

/* ---------- Owner ---------- */
export function OwnerView() {
  const p = usePilot(), { openTrade } = useUi(), t = titles(p), { ret, spyRet } = returns(p);
  const { EQUITY, CAP, eq, spy } = p, { closed, openT } = derive(p), b = [...closed].sort((x, y) => y.pnl - x.pnl), beat = closed.filter((x) => x.excess > 0).length;
  const rows = openT.map((x) => ({ x, w: positionPct(x, EQUITY) })).sort((a, c) => c.w - a.w);
  const slides: Slide[] = [
    { id: "money", kicker: "Mr Anand · The money", title: t.ownerMoney, sub: "Return since the $100,000 start, next to what the same money would have done in the S&P 500.", source: "Source: Alpaca equity snapshots; SPY from Alpaca market data",
      main: <><div className="muted small">Portfolio value</div><div className="hero num" data-testid="owner-value">{usd(EQUITY)}</div><div className="hero-sub"><span className={cls(ret)}>{arrow(ret)} {pct(ret, 2)}</span> since $100,000 · the S&amp;P 500 did {pct(spyRet, 2)}</div>
        <div style={{ marginTop: 18 }}>{eq.length < 2 ? <Empty title="The chart starts at the open">The first point is stored a minute after the US market opens (20:00 IST).</Empty>
          : <LineChart aria="Portfolio versus S&P 500" h={260} labels={p.labels} ticks={p.ticks} series={[{ name: "Portfolio", values: eq, color: "var(--c1)" }, { name: "S&P 500 (SPY)", values: spy, color: "var(--bench)", dash: "6 4", label: "S&P 500" }]} />}</div></>,
      side: <Guide><ul><li><b>Solid blue</b> is the portfolio; <b>dashed grey</b> is $100,000 left in the S&amp;P 500.</li><li>Above the dashed line means the system is doing better than an index fund.</li></ul></Guide> },
    { id: "score", kicker: "Mr Anand · The scorecard", title: t.ownerScore, sub: "The pilot needs at least 20 completed trades, each with a written reason and a working news link.", source: "Source: Alpaca fills and pilot database",
      main: <div className="grid g2">
        <div className="tile row" style={{ gap: 18 }}><Ring done={closed.length} goal={20} /><div><div className="muted small">Trades completed</div><div className="num" style={{ fontSize: 30, fontWeight: 700 }}>{closed.length} <span className="muted" style={{ fontSize: 15 }}>of 20 needed</span></div><div className="small muted">{openT.length} open, all sold by Friday</div></div></div>
        <div className="grid" style={{ gap: 10 }}><Kpi lab="Beat the market" val={`${beat} of ${closed.length}`} note="trades that did better than the S&P 500 while held" /><Kpi lab="Rules held" val={p.breaches ? "Check" : "All"} note="no stock above the cap · cash never below zero · every trade tied to news" /></div>
        <div style={{ gridColumn: "1 / -1" }}>{b.length ? <div className="grid g2"><Story t={b[0]} label="Best" note={b[0].exitNote} onOpen={openTrade} /><Story t={b[b.length - 1]} label="Worst" note={b[b.length - 1].exitNote} onOpen={openTrade} /></div> : <Empty title="No trade has closed yet">The best and the worst trade appear here once trades finish.</Empty>}</div></div> },
    { id: "spread", kicker: "Mr Anand · Why the money is spread out", title: t.ownerSpread, sub: `The committee capped every company at 10% of the portfolio (now ${CAP}%), so one bad call cannot sink the pilot.`, source: "Source: Alpaca positions at last price",
      main: rows.length ? <HBars aria="Open positions as a share of the portfolio" max={Math.max(12, CAP * 1.2)} refLine={{ value: CAP, label: `Cap ${CAP}%` }} fmt={(v) => `${v.toFixed(1)}%`} onSelect={(id) => openTrade(id)} rows={rows.map(({ x, w }) => ({ id: x.id, label: <><b>{x.ticker}</b> <span className="muted">{x.company}</span></>, value: w, tip: <>{x.company}: {w.toFixed(1)}% of the portfolio</> }))} />
        : <Empty title="No position is open right now">When the system buys, each position appears here as a bar against the {CAP}% cap line.</Empty>,
      side: <Guide><ul><li>Each bar is one company&apos;s share of the portfolio.</li><li>The dashed line is the most any single company may hold.</li></ul></Guide> },
  ];
  return <Deck slides={slides} />;
}

/* ---------- How it works ---------- */
export function HowView() {
  const slides: Slide[] = [
    { id: "flow", kicker: "How it works · The flow", title: "AI reads and writes; code decides and enforces every limit; Alpaca executes; people set the rules", sub: "Six steps from a headline to a trade, and back into what the system learns.", source: "Source: the pilot brief and the build specification",
      main: <div className="steps">{FLOW.map(([n, h, t]) => <div className="step" key={n}><span className="n">{n}</span><b>{h}</b><div className="small muted">{t}</div></div>)}</div> },
    { id: "day", kicker: "How it works · A trading day", title: "Every US trading day runs the same schedule, unattended", sub: "Times are Indian Standard Time; the US market opens at 20:00 IST (09:30 ET).", source: "Source: the scheduler configuration",
      main: <ul className="daytl">{DAY_IST.map(([t, x]) => <li key={t} className={/open|entr|market/i.test(x) ? "mkt" : ""}><span className="tm">{t}</span><span>{x}</span></li>)}</ul> },
    { id: "who", kicker: "How it works · Who sees what", title: "Four audiences, four views, each shown only what it needs", source: "Source: the pilot brief",
      main: <div className="tblwrap"><table className="tbl plain"><tbody>{[["Karthik", "Every trade with reason and news link, the news funnel, source trust and learning, rules and emails, daily cost, job health."], ["Family 07", "Its share's value and change, plain-English trade stories, the rules protecting the money. No other family's data, no costs."], ["Mr Anand", "Portfolio value, return vs $100,000 and vs the S&P 500, trades completed, best and worst trade."], ["Committee", "After 18 Dec: the Alpaca records plus this dashboard; every order's client ID opens its trade page."]].map(([a, b]) => <tr key={a} style={{ cursor: "default" }}><td className="t" style={{ width: 160 }}>{a}</td><td>{b}</td></tr>)}</tbody></table></div> },
    { id: "map", kicker: "How it works · Component map", title: "From trigger to the people who decide", sub: "Numbers trace the path through the system. Click to open the full-size image.", source: "Source: component map from the build specification",
      main: <a href="/component-map.webp" target="_blank" rel="noopener noreferrer"><Image src="/component-map.webp" alt="Anchorline component map: actors by trigger, input, context, processing, AI and output" width={2000} height={1905} style={{ width: "100%", maxHeight: 620, objectFit: "contain", height: "auto", borderRadius: 10, background: "#fff" }} unoptimized /></a> },
  ];
  return <Deck slides={slides} />;
}
