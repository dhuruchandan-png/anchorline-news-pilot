import Link from "next/link";
import { getPilot } from "@/lib/getPilot";
import { derive } from "@/lib/pilot";
import { pct } from "@/lib/fmt";

const cards = [["/karthik", "Karthik", "Investment head", "Every trade, its reason and news link, source trust, rules, emails and daily running cost."], ["/family/family-07", "Family 07", "Point of contact", "This family's share in plain words. No costs, no other families."], ["/owner", "Mr Anand", "Owner", "One screen: value, return vs $100,000 and vs the S&P 500, trades completed."]];
export default async function Landing() {
  const p = await getPilot(), { closed, openT } = derive(p), { EQUITY, START } = p;
  return <section>
    <div className="hdr"><div><h1>Anchorline Capital · news-driven paper-trading pilot</h1><p>14–18 Dec 2026 · $100,000 pretend money at Alpaca · runs on its own, every US trading day</p></div>
      <div className="row small"><span className="chip ok">Paper only</span><span className="chip">{closed.length} trades completed · {openT.length} open · {pct((EQUITY / START - 1) * 100, 2)}</span></div></div>
    <div className="landing">{cards.map(([h, t, r, d]) => <Link key={h} href={h} className="lcard"><div className="muted small">{r}</div><h2>{t}</h2><div className="small">{d}</div><div style={{ marginTop: 10, fontWeight: 600 }}>Open →</div></Link>)}</div>
    <p style={{ marginTop: 16 }}><Link href="/how" className="linkbtn">How it works →</Link></p>
  </section>;
}
