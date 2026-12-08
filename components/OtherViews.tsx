"use client";
import { useState } from "react";
import Image from "next/image";
import { DAY_IST, FLOW } from "@/lib/data";
import { derive, type Trade } from "@/lib/pilot";
import { Card, Chip, LineChart, Seg, arrow, cls, pct, sgnUsd, usd } from "./ui";
import { usePilot, useUi } from "./Shell";

const Empty = ({ children }: { children: React.ReactNode }) => <p className="muted" style={{ padding: 12, margin: 0 }}>{children}</p>;

export function FamilyView({ name, share }: { name: string; share: number }) {
  const { openTrade } = useUi(); const p = usePilot(); const [r, setR] = useState<"all" | "today">("all");
  const { EQUITY, START, CASH, CAP, eq, trades } = p, { closed, openT } = derive(p);
  const v = EQUITY * share, st = START * share, from = r === "all" ? 0 : p.todayFrom, wins = closed.filter((t) => t.pnl > 0).length;
  const recent = [...trades].sort((a, b) => b.entryTs - a.entryTs).slice(0, 6);
  return <section>
    <div className="hdr"><div><h1>{name} · your share of the pilot</h1><p>A view for the family&apos;s point of contact. It shows only this family&apos;s share.</p></div><Chip>Illustrative share: 1/14 = {(share * 100).toFixed(2)}% (to be replaced with Anchorline&apos;s real allocation)</Chip></div>
    <div className="grid g21">
      <Card><p className="muted" style={{ margin: 0 }}>Value of {name}&apos;s share today</p><div className="hero num" data-testid="fam-value">{usd(v)}</div>
        <div className="hero-sub"><span className={cls(v - st)}>{arrow(v - st)} {sgnUsd(v - st)} ({pct((v / st - 1) * 100, 2)})</span> since the pilot began with {usd(st)}</div>
        <div style={{ margin: "12px 0 4px" }}><Seg label="Range" opts={[["all", "Since 14 Dec"], ["today", "Today"]]} value={r} onChange={setR} /></div>
        {eq.length - from < 2 ? <Empty>The chart starts once the pilot opens on Mon 14 Dec.</Empty> : <LineChart aria={`${name} share value`} h={200} endLabels={false} labels={p.labels.slice(from)} ticks={r === "all" ? p.ticks : p.todayTicks} series={[{ name: `${name}'s share`, values: eq.slice(from).map((x) => Math.round(x * share)), color: "var(--series-1)" }]} />}</Card>
      <Card><h3>In plain words</h3><div className="small" style={{ fontSize: 14, lineHeight: 1.6 }}>{closed.length ? <>Since Monday the pilot has finished <b>{closed.length}</b> trades: <b>{wins}</b> made money and <b>{closed.length - wins}</b> lost a little, each one capped by a stop.</> : "The pilot has not finished a trade yet."} Right now money is spread across <b>{openT.length}</b> companies and {((CASH / EQUITY) * 100).toFixed(0)}% is kept in cash. Your family&apos;s share is up <b className={cls(v - st)}>{sgnUsd(v - st)}</b>.</div>
        <div className="sect"><h4>The rules protecting this money</h4><ul className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}><li>No single company is more than {CAP}% of the pilot.</li><li>The account never borrows money and never runs out of cash.</li><li>Every purchase is tied to a specific public news item you can open.</li><li>Every position is sold within three trading days.</li></ul></div>
        <p className="small muted" style={{ marginTop: 14 }}>This is a paper-trading pilot with pretend money. Nothing here is investment advice.</p></Card>
    </div>
    <Card style={{ marginTop: 14 }}><h3>What the pilot did recently</h3><p className="sub">Newest first · tap a card for the reason and the news link</p>
      <div className="grid g3">{!recent.length && <Empty>Nothing yet. The first purchase appears here with its reason and news link.</Empty>}{recent.map((t) => <div key={t.id} className="storycard" role="button" tabIndex={0} style={{ cursor: "pointer" }} onClick={() => openTrade(t.id)} onKeyDown={(e) => e.key === "Enter" && openTrade(t.id)}>
        <div className="spread"><span className="h">{t.company}</span><span className={`num ${cls(t.pnl)}`}>{t.open ? "holding" : `${sgnUsd(t.pnl * share)} for you`}</span></div>
        <div className="small" style={{ marginTop: 4 }}>{t.open ? "Bought" : "Bought and sold"} after news: {t.event}.</div><div className="small muted" style={{ marginTop: 4 }}>{t.open ? "Will be sold by " + (t.exitNote.split("by ")[1] ?? "Friday") : t.exitNote}</div></div>)}</div></Card>
  </section>;
}

export function OwnerView() {
  const { openTrade } = useUi(); const p = usePilot();
  const { EQUITY, START, CAP, eq, spy } = p, { closed, openT } = derive(p);
  const ret = (EQUITY / START - 1) * 100, spyRet = ((spy[spy.length - 1] ?? START) / START - 1) * 100, b = [...closed].sort((x, y) => y.pnl - x.pnl), lg = [...openT].sort((x, y) => y.cur * y.qty - x.cur * x.qty)[0];
  const one = (t: Trade, l: string) => <div className="storycard" role="button" tabIndex={0} style={{ cursor: "pointer", marginTop: 8 }} onClick={() => openTrade(t.id)} onKeyDown={(e) => e.key === "Enter" && openTrade(t.id)}><div className="spread"><span className="h">{l}: {t.ticker} · {t.company}</span><b className={`num ${cls(t.pnl)}`}>{sgnUsd(t.pnl)}</b></div><div className="small muted">{t.event} · {t.exitNote}</div></div>;
  return <section>
    <div className="hdr"><div><h1>Portfolio summary</h1><p>For Mr Anand · the whole pilot on one screen</p></div></div>
    <div className="grid g21">
      <Card><p className="muted" style={{ margin: 0 }}>Portfolio value</p><div className="hero num" data-testid="owner-value">{usd(EQUITY)}</div><div className="hero-sub"><span className={cls(ret)}>{arrow(ret)} {pct(ret, 2)}</span> since $100,000 · the S&amp;P 500 did {pct(spyRet, 2)}</div>
        <div style={{ marginTop: 10 }}>{eq.length < 2 ? <Empty>The chart starts once the pilot opens on Mon 14 Dec.</Empty> : <LineChart aria="Portfolio versus S&P 500" h={240} labels={p.labels} ticks={p.ticks} series={[{ name: "Portfolio", values: eq, color: "var(--series-1)" }, { name: "S&P 500 (SPY)", values: spy, color: "var(--bench)", dash: "6 4", label: "S&P 500" }]} />}</div></Card>
      <div className="grid" style={{ gap: 14 }}>
        <div className="card kpi"><div className="lab">Trades completed</div><div className="val num">{closed.length} <span className="muted" style={{ fontSize: 15 }}>of 20 needed</span></div><div className="note">{openT.length} more will close by Friday</div></div>
        <div className="card kpi"><div className="lab">Beat the market</div><div className="val num">{closed.filter((t) => t.excess > 0).length} of {closed.length}</div><div className="note">trades that did better than the S&amp;P 500 while held</div></div>
        <div className="card kpi"><div className="lab">Rules held</div><div className="val">{p.breaches ? "Check" : "All"}</div><div className="note">no stock above the cap · cash never below zero · every trade tied to news</div></div>
      </div>
    </div>
    <div className="grid g2" style={{ marginTop: 14 }}>
      <Card><h3>Best and worst trade so far</h3>{b.length ? <>{one(b[0], "Best")}{one(b[b.length - 1], "Worst")}</> : <Empty>No trade has closed yet.</Empty>}</Card>
      <Card><h3>Why the money is spread out</h3><p className="small" style={{ fontSize: 14, lineHeight: 1.6, margin: "6px 0 0" }}>The committee capped every company at 10% of the portfolio (now {CAP}%) so that one bad call cannot sink the pilot. The system therefore spreads money across several news-backed ideas instead of putting everything into the day&apos;s hottest stock. {lg ? <>Today the largest position is <b>{lg.company} at {((lg.cur * lg.qty) / EQUITY * 100).toFixed(1)}%</b>.</> : "No position is open right now."}</p></Card>
    </div>
  </section>;
}

export function HowView() {
  return <section>
    <div className="hdr"><div><h1>How the pilot works</h1><p>AI reads and writes; code decides and enforces every limit; Alpaca executes paper orders; people set the rules and judge the result.</p></div></div>
    <div className="flow">{FLOW.map(([n, h, t]) => <div className="s" key={n}><span className="n">{n}</span><div style={{ fontWeight: 650 }}>{h}</div><div className="small muted" style={{ marginTop: 4 }}>{t}</div></div>)}</div>
    <div className="grid g2" style={{ marginTop: 14 }}>
      <Card><h3>A trading day (IST)</h3><ul className="timeline small">{DAY_IST.map(([t, x]) => <li key={t}><b className="num">{t}</b> · {x}</li>)}</ul></Card>
      <Card><h3>What each viewer sees</h3><table className="tbl small"><tbody>{[["Karthik", "Every trade with reason and news link, the news funnel, source trust and learning, rules and emails, daily cost, job health."], ["Family 07", "Its share's value and change, plain-English trade stories, the rules protecting the money. No other family's data, no costs."], ["Mr Anand", "Portfolio value, return vs $100,000 and vs the S&P 500, trades completed, best and worst trade."], ["Committee", "After 18 Dec: the Alpaca records plus this dashboard; every order's client ID opens its trade page."]].map(([a, b]) => <tr key={a} style={{ cursor: "default" }}><td className="t">{a}</td><td>{b}</td></tr>)}</tbody></table></Card>
    </div>
    <Card style={{ marginTop: 14 }}><h3>Component map</h3><p className="sub">Numbers trace the path from trigger to the people who decide</p><a href="/component-map.webp" target="_blank" rel="noopener noreferrer"><Image src="/component-map.webp" alt="Anchorline component map: actors by trigger, input, context, processing, AI and output" width={2000} height={1905} style={{ width: "100%", height: "auto", borderRadius: 8 }} unoptimized /></a></Card>
  </section>;
}
