import { describe, expect, it } from "vitest";
import { Deep, guard, type DeepOut } from "../lib/ai/guards";

const text = "Acme Corp (NASDAQ: ACME) reported EPS of $1.42, above the $1.30 consensus.";
const base: DeepOut = { ticker: "ACME", company_name: "Acme", sector: null, is_specific_event: true, event_type: "earnings_beat", direction: "bullish", materiality: 4, confidence: 0.8, is_rumor_or_unconfirmed: false, is_rehash_of_older_news: false, evidence_quotes: ["EPS of $1.42"], key_numbers: [{ label: "EPS", value: 1.42, quote: "EPS of $1.42" }], sufficient: true, one_line_summary: "beat" };
const run = (o: Partial<DeepOut>, x: Partial<Parameters<typeof guard>[0]> = {}) => guard({ out: { ...base, ...o }, text, symbols: ["ACME"], validTickers: new Set(["ACME"]), linkOk: true, toolCalls: 0, minMateriality: 3, ...x }).code;

describe("guards", () => {
  it("passes a verified item", () => expect(run({})).toBe("PASSED_GUARDS"));
  it("drops a hallucinated ticker", () => { expect(run({ ticker: "ZZZZ" })).toBe("TICKER_UNVERIFIED"); expect(run({}, { validTickers: new Set() })).toBe("TICKER_UNVERIFIED"); });
  it("drops a ticker that is not in the item", () => expect(run({ ticker: "MSFT" }, { validTickers: new Set(["MSFT"]) })).toBe("TICKER_UNVERIFIED"));
  it("flags rumours, rehashes and non-events", () => { expect(run({ is_rumor_or_unconfirmed: true })).toBe("RUMOUR_UNCONFIRMED"); expect(run({ is_rehash_of_older_news: true })).toBe("STALE_REHASH"); expect(run({ is_specific_event: false })).toBe("NO_SPECIFIC_EVENT"); });
  it("needs a quote that is really in the text", () => { expect(run({ evidence_quotes: ["EPS of $9.99"] })).toBe("EVIDENCE_NOT_FOUND"); expect(run({ evidence_quotes: [] })).toBe("EVIDENCE_NOT_FOUND"); });
  it("drops a number its quote does not contain but keeps the item on its evidence quotes", () => expect(run({ key_numbers: [{ label: "EPS", value: 2.5, quote: "EPS of $1.42" }] })).toBe("PASSED_GUARDS"));
  it("parses a model number written as text and survives an unparseable one", () => {
    const r = Deep.parse({ ...base, key_numbers: [{ label: "Revenue", value: "$1.2 million", quote: "revenue of $1.2 million" }, { label: "Odd", value: "n/a", quote: "x" }] });
    expect(r.key_numbers[0].value).toBe(1.2); expect(Number.isNaN(r.key_numbers[1].value)).toBe(true);
  });
  it("insufficient at the tool cap is its own verdict", () => expect(run({ sufficient: false }, { toolCalls: 3 })).toBe("INSUFFICIENT_AT_CAP"));
  it("a broken link cannot be the cited source", () => expect(run({}, { linkOk: false })).toBe("LINK_BROKEN"));
  it("low materiality stops here", () => expect(run({ materiality: 2 })).toBe("LOW_MATERIALITY"));
});

import { TriageItem } from "../lib/pipeline/assess";
describe("triage output tolerance", () => {
  it("a null direction is neutral, not a crash", () => expect(TriageItem.parse({ id: 1, relevant: true, tickers: null, event_type: null, direction: null, materiality_guess: "3" })).toMatchObject({ id: "1", tickers: [], direction: "neutral", materiality_guess: 3 }));
  it("one malformed item does not invalidate its neighbours", () => expect([{ id: "a", relevant: "maybe" }, { id: "b", relevant: true, direction: "bullish", materiality_guess: 4 }].map((x) => TriageItem.safeParse(x).success)).toEqual([false, true]));
});

describe("a model answer with no ticker", () => {
  it("parses and ends as TICKER_UNVERIFIED instead of throwing", () => {
    const d = Deep.parse({ ...base, ticker: null, company_name: null, one_line_summary: null });
    expect(d.ticker).toBe("");
    expect(guard({ out: d, text, symbols: ["ACME"], validTickers: new Set(["ACME"]), linkOk: true, toolCalls: 0, minMateriality: 3 }).code).toBe("TICKER_UNVERIFIED");
  });
});

describe("guards under hostile model output", () => {
  const bad = ["(", "[", "A(", "\\", "*", "+", "?", ".*", "(a+)+$", "ACME|", "^", "$", "{1,", "", " ", "acme", "ACME ", "A\u0000", "𝔸𝔺𝔪𝔢"];
  it.each(bad)("ticker %j is refused without throwing", (t) => expect(run({ ticker: t }, { validTickers: new Set([t, "ACME"]), symbols: [] })).toBe(t === "ACME" ? "PASSED_GUARDS" : "TICKER_UNVERIFIED"));
  it("a regex-bomb ticker returns at once on a long article", () => { const t0 = Date.now(); run({ ticker: "(a+)+$" }, { validTickers: new Set(["(a+)+$"]) }); expect(Date.now() - t0).toBeLessThan(500); expect(guard({ out: { ...base, ticker: "(a+)+$" }, text: "a".repeat(50000) + "!", symbols: [], validTickers: new Set(["(a+)+$"]), linkOk: true, toolCalls: 0, minMateriality: 3 }).code).toBe("TICKER_UNVERIFIED"); expect(Date.now() - t0).toBeLessThan(1500); });
  it("a quote that is only spaces or empty never counts as evidence", () => expect(run({ evidence_quotes: ["", "   ", "\n"] })).toBe("EVIDENCE_NOT_FOUND"));
  it("a quote the model made up is dropped even when it sounds right", () => expect(run({ evidence_quotes: ["EPS of $1.52"] })).toBe("EVIDENCE_NOT_FOUND"));
  it("materiality and confidence are clamped, not trusted", () => { const d = Deep.parse({ ...base, materiality: 99, confidence: 7 }); expect([d.materiality, d.confidence]).toEqual([5, 1]); const e = Deep.parse({ ...base, materiality: "-4", confidence: "-1" }); expect([e.materiality, e.confidence]).toEqual([1, 0]); });
  it("an event type the model made up becomes other, not a crash", () => expect(Deep.parse({ ...base, event_type: "moon_landing" }).event_type).toBe("other"));
  it("missing booleans or non-numbers are rejected, never defaulted into a pass", () => { expect(Deep.safeParse({ ...base, sufficient: undefined }).success).toBe(false); expect(Deep.safeParse({ ...base, materiality: "high" }).success).toBe(false); expect(Deep.safeParse({ ...base, is_specific_event: "yes" }).success).toBe(false); });
});
