import { CONSTITUTION as K } from "../constitution";
export type SenderStatus = "verified" | "from_matches_unverified" | "other";
export type Change = { field: string; op: "set"; value: number | boolean; quote?: string };
type Rule = { loosens: (cur: number, next: number) => boolean; min: number; max: number };
const R: Record<string, Rule> = {
  max_position_pct: { loosens: (c, n) => n > c, min: 1, max: K.maxPositionPctCeiling },
  min_cash_pct: { loosens: (c, n) => n < c, min: K.minCashPctFloor, max: 50 },
  max_hold_trading_days: { loosens: (c, n) => n > c, min: 1, max: K.maxHoldDaysCeiling },
  max_open_positions: { loosens: (c, n) => n > c, min: 1, max: K.maxOpenPositionsCeiling },
  max_new_trades_per_day: { loosens: (c, n) => n > c, min: 1, max: K.maxNewTradesPerDayCeiling },
};
export type Result = { values: Record<string, number | boolean>; applied: string[]; held: string[]; refused: string[] };

/** Pure: validate, clamp to the constitution, apply per sender status. Unknown sender applies nothing. */
export function applyChanges(cur: Record<string, number | boolean>, changes: Change[], sender: SenderStatus): Result {
  const out: Result = { values: { ...cur }, applied: [], held: [], refused: [] };
  if (sender === "other") { out.refused = changes.map((c) => `${c.field}: sender not authorised`); return out; }
  for (const ch of changes) {
    if (ch.field === "trading_paused" && typeof ch.value === "boolean") {
      if (!ch.value && sender !== "verified") { out.held.push("resume: needs a verified sender"); continue; } // resume loosens
      out.values.trading_paused = ch.value; out.applied.push(`trading_paused → ${ch.value}`); continue;
    }
    const r = Object.hasOwn(R, ch.field) ? R[ch.field] : undefined; // "constructor" and "__proto__" are not fields
    if (!r || typeof ch.value !== "number" || !Number.isFinite(ch.value)) { out.refused.push(`${ch.field}: unsupported`); continue; }
    const next = Math.min(r.max, Math.max(r.min, ch.value));
    const clamped = next !== ch.value;
    if (r.loosens(cur[ch.field] as number, next) && sender !== "verified") { out.held.push(`${ch.field}: loosening held until verified`); continue; }
    out.values[ch.field] = next;
    out.applied.push(`${ch.field}: ${cur[ch.field]} → ${next}${clamped ? ` (clamped from ${ch.value} by the constitution)` : ""}`);
  }
  return out;
}
