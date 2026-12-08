export type Trust = { alpha: number; beta: number };
export const fromPrior = (prior: number): Trust => ({ alpha: prior * 10, beta: (1 - prior) * 10 });
export const trust = (t: Trust) => t.alpha / (t.alpha + t.beta);
/** Primary source weight 1, corroborating sources 0.5. excess = trade return − SPY return over the same hold. */
export function update(t: Trust, excessPct: number, weight = 1): Trust {
  return excessPct > 0 ? { alpha: t.alpha + weight, beta: t.beta } : { alpha: t.alpha, beta: t.beta + weight };
}
