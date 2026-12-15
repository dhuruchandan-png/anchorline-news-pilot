import { z } from "zod";
import { quoteInText } from "../engine/quotes";

export const EVENT_TYPES = ["earnings_beat", "earnings_miss", "guidance_raise", "guidance_cut", "fda_approval", "fda_rejection", "trial_success", "trial_failure", "contract_win", "contract_loss", "m_and_a_target", "m_and_a_acquirer", "buyback", "dividend_change", "offering_dilution", "analyst_upgrade", "analyst_downgrade", "executive_change", "legal_regulatory", "product_launch", "macro", "other"] as const;
// key_numbers.value: "$1.2 million" -> 1.2; an unparseable value becomes NaN and is dropped by the guard, never a crash
export const Deep = z.object({
  ticker: z.string().nullish().transform((t) => t ?? ""), company_name: z.string().nullish().transform((t) => t ?? ""), sector: z.string().nullish(), is_specific_event: z.boolean(), event_type: z.enum(EVENT_TYPES).catch("other"), direction: z.enum(["bullish", "bearish", "neutral"]).catch("neutral"), // an unknown label is "other"/"neutral", never a crash
  materiality: z.coerce.number().transform((n) => Math.min(5, Math.max(1, Math.round(n)))), confidence: z.coerce.number().transform((n) => Math.min(1, Math.max(0, n))), is_rumor_or_unconfirmed: z.boolean(), is_rehash_of_older_news: z.boolean(),
  evidence_quotes: z.array(z.string()).default([]), key_numbers: z.array(z.object({ label: z.string(), value: z.union([z.number(), z.string()]).transform((v) => typeof v === "number" ? v : parseFloat(v.replace(/[^0-9.\-]/g, ""))), quote: z.string() })).default([]), event_time: z.string().nullish(),
  sufficient: z.boolean(), insufficient_reason: z.string().nullish(), one_line_summary: z.string().nullish().transform((t) => t ?? ""),
});
export type DeepOut = z.infer<typeof Deep>;
export type Verdict = { code: string; quotes: string[]; numbers: DeepOut["key_numbers"]; notes: string[] };

/** Code checks the model's answer. First failing rule wins; the AI never sets a verdict itself. */
export function guard(a: { out: DeepOut; text: string; symbols: string[]; validTickers: Set<string>; linkOk: boolean; toolCalls: number; minMateriality: number }): Verdict {
  const { out } = a, notes: string[] = [];
  const quotes = out.evidence_quotes.filter((q) => { const ok = quoteInText(q, a.text); if (!ok) notes.push(`quote not found: ${q.slice(0, 60)}`); return ok; });
  // Spec 6.2: a number whose quote is missing, or that does not parse from its quote, is dropped (never shown); the item stands or falls on its evidence quotes.
  const numbers = out.key_numbers.filter((k) => { const ok = Number.isFinite(k.value) && quoteInText(k.quote, a.text) && k.quote.replace(/,/g, "").includes(String(k.value).replace(/,/g, "")); if (!ok) notes.push(`number dropped: ${k.label}`); return ok; });
  const shapeOk = /^[A-Z][A-Z0-9.-]{0,9}$/.test(out.ticker), inText = shapeOk && a.validTickers.has(out.ticker) && new RegExp(`\\b${out.ticker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(a.text); // the ticker is model output: escape it fully, and only look it up once it is a real symbol
  const code =
    !shapeOk || !a.validTickers.has(out.ticker) || !(a.symbols.includes(out.ticker) || inText) ? "TICKER_UNVERIFIED"
    : !out.sufficient ? (a.toolCalls >= 3 ? "INSUFFICIENT_AT_CAP" : "EVIDENCE_NOT_FOUND")
    : out.is_rumor_or_unconfirmed ? "RUMOUR_UNCONFIRMED"
    : out.is_rehash_of_older_news ? "STALE_REHASH"
    : !out.is_specific_event ? "NO_SPECIFIC_EVENT"
    : !quotes.length ? "EVIDENCE_NOT_FOUND"
    : !a.linkOk ? "LINK_BROKEN"
    : out.materiality < a.minMateriality ? "LOW_MATERIALITY"
    : "PASSED_GUARDS";
  return { code, quotes, numbers, notes };
}
