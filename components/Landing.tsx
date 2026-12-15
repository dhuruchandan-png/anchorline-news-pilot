"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { derive } from "@/lib/pilot";
import { pct, usd } from "@/lib/fmt";
import { usePilot } from "./Shell";

function useTween(to: number, ms = 1000) {
  const [v, setV] = useState(0);
  useEffect(() => { let raf = 0; const t0 = performance.now(); const f = (t: number) => { const k = Math.min(1, (t - t0) / ms); setV(to * (1 - Math.pow(1 - k, 3))); if (k < 1) raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf); }, [to, ms]);
  return v;
}

const CARDS = [
  { href: "/karthik", who: "Karthik · Investment head", title: "Mission control", d: "Every trade with its reason and news link, the live decision pipeline, source trust, rules, emails and the running cost per day.", glyph: "◈", hue: "var(--series-1)", tags: ["Trades", "News radar", "Costs"] },
  { href: "/family/family-07", who: "Family 07 · Point of contact", title: "My family's share", d: "Their share of the portfolio in plain words, with recent trades explained simply. No costs, no other families.", glyph: "◉", hue: "var(--series-3)", tags: ["Plain words", "Share value"] },
  { href: "/owner", who: "Mr Anand · Owner", title: "The summary", d: "One screen: portfolio value, return against $100,000 and against the S&P 500, trades completed out of 20.", glyph: "★", hue: "var(--series-2)", tags: ["Return", "vs S&P 500"] },
];

export function Landing() {
  const p = usePilot(), { closed, openT } = derive(p), ret = (p.EQUITY / p.START - 1) * 100;
  const eq = useTween(p.EQUITY), done = Math.round(useTween(closed.length, 700));
  return <section className="landing2">
    <div className="hero2">
      <div className="orb o1" /><div className="orb o2" />
      <span className="eyebrow"><i className="dot" /> Paper money only · runs on its own, every US trading day</span>
      <h1>News in. <em>Reasons</em> out.<br />Twenty trades, zero guesses.</h1>
      <p>Anchorline reads public news, argues every trade in writing, and buys and sells $100,000 of pretend money at Alpaca between 14 and 18 December 2026.</p>
      <div className="stats">
        <div className="stat"><small>Portfolio</small><b className="num">{usd(eq)}</b><span className={ret >= 0 ? "up" : "down"}>{pct(ret, 2)} since start</span></div>
        <div className="stat"><small>Completed trades</small><b className="num">{done}<span className="muted"> / 20</span></b><span className="muted">goal by Fri 18 Dec</span></div>
        <div className="stat"><small>Open now</small><b className="num">{openT.length}</b><span className="muted">each sold within 3 days</span></div>
        <div className="stat"><small>Headlines read</small><b className="num">{(p.funnel[0]?.[1] ?? p.news.length).toLocaleString()}</b><span className="muted">every one gets a verdict</span></div>
      </div>
    </div>
    <h2 className="pick">Choose your view</h2>
    <div className="lgrid">{CARDS.map((c, i) => <Link key={c.href} href={c.href} className="vcard card" style={{ ["--hue" as string]: c.hue, ["--i" as string]: i }}>
      <span className="glyph">{c.glyph}</span><div className="muted small">{c.who}</div><h3>{c.title}</h3><p>{c.d}</p>
      <div className="tags">{c.tags.map((t) => <span key={t} className="chip">{t}</span>)}</div><span className="go">Open view →</span></Link>)}</div>
    <Link href="/how" className="card howbar"><span className="glyph">⌁</span><div><b>How it works</b><div className="muted small">The six-step flow, a trading day in IST, who sees what.</div></div><span className="go">Explore →</span></Link>
  </section>;
}
