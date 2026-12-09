import { gemini, BudgetHit } from "../ai/gemini";
import { PROMPTS } from "../ai/prompts";
import { numbersOk } from "../engine/numbers";
import { derive, type Pilot } from "../pilot";
import type { Db } from "../pipeline/common";

/** Only stored facts go to the model; the same text is the number-check reference and the fallback. */
export function records(p: Pilot, url: string) {
  const { closed, openT, realised, unreal, wins } = derive(p), ret = (p.EQUITY / p.START - 1) * 100;
  const line = (t: (typeof p.trades)[number]) => `${t.ticker} ${t.open ? "open" : "closed"}: ${t.event}. P&L ${t.pnl >= 0 ? "+" : "-"}$${Math.abs(t.pnl).toFixed(2)} (${t.pct.toFixed(1)}%). Reason: ${t.reason}`;
  return [
    `Portfolio value $${p.EQUITY.toFixed(2)}, ${ret >= 0 ? "up" : "down"} ${Math.abs(ret).toFixed(2)}% from $${p.START.toFixed(2)}. Cash $${p.CASH.toFixed(2)}.`,
    `${closed.length} trades completed of 20, ${wins} beat the S&P 500, realised P&L $${realised.toFixed(2)}. ${openT.length} open positions, unrealised P&L $${unreal.toFixed(2)}.`,
    `Rules version ${p.conditionsVersion}: maximum ${p.CAP}% in one stock.`,
    ...p.trades.slice(0, 8).map(line),
    `${p.news.length} headlines stored. Dashboard: ${url}/karthik`,
  ].join("\n");
}

export async function answerQuestion(db: Db, question: string, p: Pilot, url: string) {
  const facts = records(p, url);
  try {
    const r = await gemini(db, { purpose: "email", system: PROMPTS.answer.system, contents: [{ role: "user", parts: [{ text: `<question>${question.slice(0, 1500)}</question>\n<records>\n${facts}\n</records>` }] }] });
    const t = r.text.trim();
    if (t && numbersOk(t, facts)) return t;
    console.warn("answer failed the number check, using the status summary");
  } catch (e) { if (!(e instanceof BudgetHit)) console.error("answer call failed", e); }
  return `Here is the current status from the stored records:\n${facts}`;
}
