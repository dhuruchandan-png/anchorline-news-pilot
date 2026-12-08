import { describe, expect, it } from "vitest";
import { clean, parseRss, parseSecAtom, tickersIn } from "../lib/sources/rss";

const RSS = `<rss><channel><item><title>Acme Corp (NASDAQ: ACME) beats Q3 estimates</title><link>https://x.test/a</link><guid>g1</guid><pubDate>Tue, 8 Dec 2026 20:30:00 +0000</pubDate><description><![CDATA[<p>Revenue rose 12% <script>alert(1)</script>to $4.1M. (NYSE: ZZ.B)</p>]]></description></item><item><title>No date</title><link>https://x.test/b</link></item></rss>`;

describe("sources", () => {
  it("finds tickers in newswire brackets", () => { expect(tickersIn("Foo (NASDAQ: ABC) and (NYSE American: XY) and (OTC: NOPE)")).toEqual(["ABC", "XY"]); });
  it("parses RSS, strips scripts, skips malformed items", () => {
    const r = parseRss(RSS, "prnewswire", "prnewswire");
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ url: "https://x.test/a", providerId: "g1", symbols: ["ACME", "ZZ.B"] });
    expect(r[0].body).toContain("Revenue rose 12%"); expect(r[0].body).not.toContain("alert");
  });
  it("caps text", () => { expect(clean("<p>" + "a".repeat(20000) + "</p>")).toHaveLength(12000); });
  it("parses SEC atom entries", () => {
    const x = `<feed><entry><title>8-K - ACME CORP (0001234567) (Filer)</title><link href="https://sec.test/f"/><updated>2026-12-08T15:00:00-05:00</updated><id>urn:1</id></entry><entry><title>4 - Other</title><link href="u"/><updated>2026-12-08T15:00:00-05:00</updated></entry></feed>`;
    expect(parseSecAtom(x)).toEqual([{ company: "ACME CORP", cik: "0001234567", url: "https://sec.test/f", id: "urn:1", updated: new Date("2026-12-08T20:00:00Z") }]);
  });
});

import { fromAlpacaNews } from "../lib/ingest";
describe("alpaca news", () => {
  it("keys the source by the real publisher and keeps ticker symbols", () => {
    const n = fromAlpacaNews({ id: 7, headline: "Acme <b>beats</b> Q3", author: "", created_at: "2026-12-08T20:32:00Z", summary: "s", content: "<p>EPS of $1.42</p>", url: "https://x.test/n", symbols: ["ACME"], source: "fiscal.ai" });
    expect(n).toMatchObject({ sourceKey: "alpaca:fiscal.ai", providerId: "7", symbols: ["ACME"], headline: "Acme beats Q3", body: "EPS of $1.42" });
  });
});

import { linkVerdict } from "../lib/links";
describe("link verdict", () => {
  it("2xx and 3xx open", () => { expect(linkVerdict(200, "x.test").ok).toBe(true); expect(linkVerdict(301, "x.test").ok).toBe(true); });
  it("an anti-bot status counts only for known publishers and is marked blocked", () => {
    expect(linkVerdict(403, "www.prnewswire.com")).toEqual({ ok: true, blocked: true });
    expect(linkVerdict(403, "ir.alxoncology.com").ok).toBe(true);
    expect(linkVerdict(403, "random-blog.test").ok).toBe(false);
  });
  it("dead links and timeouts never pass, even on a known publisher", () => { expect(linkVerdict(404, "www.prnewswire.com").ok).toBe(false); expect(linkVerdict(500, "www.businesswire.com").ok).toBe(false); expect(linkVerdict(null, "www.businesswire.com").ok).toBe(false); });
});
