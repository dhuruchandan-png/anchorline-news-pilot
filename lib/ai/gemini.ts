import type { sql } from "../db";
type Db = ReturnType<typeof sql>;
export type Part = { text?: string; functionCall?: { name: string; args: Record<string, unknown> }; functionResponse?: { name: string; response: unknown } };
export type Content = { role: "user" | "model"; parts: Part[] };
export type Tool = { name: string; description: string; parameters: Record<string, unknown> };

const price = () => ({ inp: Number(process.env.LLM_PRICE_IN_PER_M ?? 0.75), out: Number(process.env.LLM_PRICE_OUT_PER_M ?? 3.75) });
export class BudgetHit extends Error {}

/** Spend today (ET calendar day) from llm_calls. Over budget = fail closed, no new entries. */
export async function spentToday(db: Db) {
  const r = await db`select coalesce(sum(cost_usd),0)::float as s from llm_calls where created_at >= date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York'`;
  return Number(r[0].s);
}

/** The only model gateway. 45 s timeout, one retry, every call logged with tokens and cost. */
export async function gemini(db: Db, a: { purpose: string; ref?: string; system: string; contents: Content[]; tools?: Tool[]; json?: boolean }, f: typeof fetch = fetch) {
  const key = process.env.GEMINI_API_KEY, model = process.env.GEMINI_MODEL ?? "gemini-flash-latest";
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  if ((await spentToday(db)) >= Number(process.env.LLM_DAILY_BUDGET_USD ?? 5)) throw new BudgetHit("daily AI budget reached");
  const body = JSON.stringify({ systemInstruction: { parts: [{ text: a.system }] }, contents: a.contents, ...(a.tools ? { tools: [{ functionDeclarations: a.tools }] } : {}), generationConfig: { temperature: 0, ...(a.json && !a.tools ? { responseMimeType: "application/json" } : {}) } });
  let last: unknown;
  for (let i = 0; i < 2; i++) {
    const t0 = Date.now();
    try {
      const r = await f(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body, signal: AbortSignal.timeout(45000) });
      if (!r.ok) throw new Error(`Gemini ${r.status}: ${(await r.text()).slice(0, 200)}`);
      const j = await r.json() as { candidates?: { content?: Content }[]; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number } };
      const tin = j.usageMetadata?.promptTokenCount ?? 0, tout = (j.usageMetadata?.candidatesTokenCount ?? 0) + (j.usageMetadata?.thoughtsTokenCount ?? 0), // thinking tokens are billed as output
         p = price();
      await db`insert into llm_calls(purpose, model, tokens_in, tokens_out, cost_usd, latency_ms, ok, ref) values (${a.purpose}, ${model}, ${tin}, ${tout}, ${(tin * p.inp + tout * p.out) / 1e6}, ${Date.now() - t0}, true, ${a.ref ?? null})`;
      const parts = j.candidates?.[0]?.content?.parts ?? [];
      return { parts, text: parts.map((x) => x.text ?? "").join(""), calls: parts.filter((x) => x.functionCall).map((x) => x.functionCall!) };
    } catch (e) {
      last = e; console.error("gemini call failed", a.purpose, i + 1, e);
      await db`insert into llm_calls(purpose, model, ok, latency_ms, ref) values (${a.purpose}, ${model}, false, ${Date.now() - t0}, ${a.ref ?? null})`;
    }
  }
  throw last;
}
/** Models sometimes wrap JSON in a code fence; extract the first JSON value. */
export const parseJson = (t: string): unknown => JSON.parse(t.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim());
