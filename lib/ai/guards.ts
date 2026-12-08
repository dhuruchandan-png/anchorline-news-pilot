import { z } from "zod";
import { quoteInText } from "../engine/quotes";

export const EVENT_TYPES = ["earnings_beat", "earnings_miss", "guidance_raise", "guidance_cut", "fda_approval", "fda_rejection", "trial_success", "trial_failure", "contract_win", "contract_loss", "m_and_a_target", "m_and_a_acquirer", "buyback", "dividend_change", "offering_dilution", "analyst_upgrade", "analyst_downgrade", "executive_change", "legal_regulatory", "product_launch", "macro", "other"] as const;
export const Deep = z.object({
  ticker: z.string(), company_name: z.string(), sector: z.string().nullish(), is_specific_event: z.boolean(), event_type: z.enum(EVENT_TYPES).catch("other"), direction: z.enum(["bullish", "bearish", "neutral"]).catch("neutral"), // an unknown label is "other"/"neutral", never a crash
  materiality: z.coerce.number().transform((n) => Math.min(5, Math.max(1, Math.round(n)))), confidence: z.coerce.number().transform((n) => Math.min(1, Math.max(0, n))), is_rumor_or_unconfirmed: z.boolean(), is_rehash_of_older_news: z.boolean(),
  evidence_quotes: z.array(z.string()).default([]), key_numbers: z.array(z.object({ label: z.string(), value: z.coerce.number(), quote: z.string() })).default([]), event_time: z.string().nullish(),
  sufficient: z.boolean(), insufficient_reason: z.string().nullish(), one_line_summary: z.string(),
});
export type DeepOut = z.infer<typeof Deep>;
export type Verdict = { code: string; quotes: string[]; notes: string[] };

/** Code checks the model's answer. First failing rule wins; the AI never sets a verdict itself. */
export function guard(a: { out: DeepOut; text: string; symbols: string[]; validTickers: Set<string>; linkOk: boolean; toolCalls: number; minMateriality: number }): Verdict {
  const { out } = a, notes: string[] = [];
  const quotes = out.evidence_quotes.filter((q) => { const ok = quoteInText(q, a.text); if (!ok) notes.push(`quote not found: ${q.slice(0, 60)}`); return ok; });
  const numbersGood = out.key_numbers.every((k) => { const ok = quoteInText(k.quote, a.text) && k.quote.replace(/,/g, "").includes(String(k.value).replace(/,/g, "")); if (!ok) notes.push(`number unverified: ${k.label}`); return ok; });
  const inText = new RegExp(`\\b${out.ticker.replace(/[.]/g, "\\.")}\\b`).test(a.text);
  const code =
    !a.validTickers.has(out.ticker) || !(a.symbols.includes(out.ticker) || inText) ? "TICKER_UNVERIFIED"
    : !out.sufficient ? (a.toolCalls >= 3 ? "INSUFFICIENT_AT_CAP" : "EVIDENCE_NOT_FOUND")
    : out.is_rumor_or_unconfirmed ? "RUMOUR_UNCONFIRMED"
    : out.is_rehash_of_older_news ? "STALE_REHASH"
    : !out.is_specific_event ? "NO_SPECIFIC_EVENT"
    : !quotes.length || !numbersGood ? "EVIDENCE_NOT_FOUND"
    : !a.linkOk ? "LINK_BROKEN"
    : out.materiality < a.minMateriality ? "LOW_MATERIALITY"
    : "PASSED_GUARDS";
  return { code, quotes, notes };
}
