export type KillType = "day_loss" | "equity_floor" | "order_rejections";
export type KillInput = { equity: number; prevClose: number; dayLossHaltPct: number; closeAllEquity: number; lastOrderStatuses: string[]; active: KillType[] };
export type KillDecision = { raise: { type: KillType; detail: string; closeAll?: boolean }[]; clear: KillType[] };

/** Pure: what the exit monitor must raise or clear this minute. Thresholds come from the stored conditions, never from here. */
export function evaluateKill(i: KillInput): KillDecision {
  const raise: KillDecision["raise"] = [], clear: KillType[] = [], has = (t: KillType) => i.active.includes(t);
  const dayLoss = i.equity < i.prevClose * (1 - i.dayLossHaltPct / 100);
  if (dayLoss && !has("day_loss")) raise.push({ type: "day_loss", detail: `equity ${i.equity.toFixed(2)} is more than ${i.dayLossHaltPct}% below the previous close ${i.prevClose.toFixed(2)}` });
  if (!dayLoss && has("day_loss")) clear.push("day_loss");
  if (i.equity < i.closeAllEquity && !has("equity_floor")) raise.push({ type: "equity_floor", detail: `equity ${i.equity.toFixed(2)} is below ${i.closeAllEquity}`, closeAll: true }); // cleared only by a verified "resume" email
  const lastThree = i.lastOrderStatuses.slice(0, 3), rejected = lastThree.length === 3 && lastThree.every((s) => s === "rejected");
  if (rejected && !has("order_rejections")) raise.push({ type: "order_rejections", detail: "the last 3 orders were rejected in a row" });
  if (!rejected && has("order_rejections")) clear.push("order_rejections");
  return { raise, clear };
}
