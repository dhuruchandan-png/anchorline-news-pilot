"use client";
import Link from "next/link";
import { derive } from "@/lib/pilot";
import { returns } from "@/lib/story";
import { pct, usd } from "@/lib/fmt";
import { usePilot } from "./Shell";

const CARDS = [
  { href: "/karthik", small: "Investment head", title: "Karthik", d: "Every trade with its reason and news link, the decision funnel, source trust, rules, emails and the running cost per day.", cta: "Open the 14-slide deck" },
  { href: "/family/family-07", small: "Point of contact", title: "Family 07", d: "Their share of the portfolio in plain words, with recent trades explained simply. No costs, no other families.", cta: "Open their view" },
  { href: "/owner", small: "Owner", title: "Mr Anand", d: "Portfolio value, return against $100,000 and against the S&P 500, and trades completed out of 20.", cta: "Open the summary" },
  { href: "/how", small: "Explainer", title: "How it works", d: "The six-step flow, a trading day in IST, who sees what, and the component map.", cta: "See how it works" },
];

/** The cover slide of the whole deck: one sentence on what this is, four live numbers, four doors. */
export function Landing() {
  const p = usePilot(), { closed, openT } = derive(p), { ret, spyRet } = returns(p);
  return <section className="cover" aria-labelledby="cover-h">
    <div>
      <div className="kicker">Anchorline Capital · News-driven paper-trading pilot · 14–18 Dec 2026</div>
      <h1 id="cover-h">News in. Reasons out.<br />Twenty trades, zero guesses.</h1>
      <p className="lead">Anchorline reads public news, argues every trade in writing, and buys and sells $100,000 of pretend money at Alpaca, unattended, every US trading day. Paper money only.</p>
    </div>
    <div className="cstats" data-testid="cover-stats">
      <div className="cstat"><small>Portfolio</small><b className="num">{usd(p.EQUITY)}</b><span className={ret >= 0 ? "up" : "down"}>{pct(ret, 2)} since start · S&amp;P 500 {pct(spyRet, 2)}</span></div>
      <div className="cstat"><small>Completed trades</small><b className="num">{closed.length} / 20</b><span>goal by Fri 18 Dec</span></div>
      <div className="cstat"><small>Open now</small><b className="num">{openT.length}</b><span>each sold within 3 trading days</span></div>
      <div className="cstat"><small>Headlines read</small><b className="num">{(p.funnel[0]?.[1] ?? p.news.length).toLocaleString("en-US")}</b><span>every one gets a verdict</span></div>
    </div>
    <nav className="vcards" aria-label="Choose a view">{CARDS.map((c) => <Link key={c.href} href={c.href} className="vcard"><small>{c.small}</small><b>{c.title}</b><span>{c.d}</span><em>{c.cta} →</em></Link>)}</nav>
  </section>;
}
