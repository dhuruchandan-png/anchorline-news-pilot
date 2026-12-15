/** Fraction of entry_max by score tier; null = below every tier. Floor tier only when behind pace. */
export function weightTier(score: number, behind: boolean): number | null {
  if (score >= 0.8) return 1;
  if (score >= 0.7) return 0.75;
  if (score >= 0.62) return 0.6;
  if (behind && score >= 0.5) return 0.35;
  return null;
}
export function sizeEntry(a: { score: number; behind: boolean; equity: number; limitPrice: number; entryMaxPct: number; gapPct: number }) {
  const tier = weightTier(a.score, a.behind);
  if (tier === null) return { qty: 0, reason: "BELOW_THRESHOLD" as const };
  const half = a.gapPct >= 6 ? 0.5 : 1;
  const qty = Math.floor(((tier * half * a.entryMaxPct) / 100 * a.equity) / a.limitPrice);
  return !Number.isFinite(qty) || qty < 1 ? { qty: 0, reason: "SIZE_TOO_SMALL" as const } : { qty, reason: null };
}
