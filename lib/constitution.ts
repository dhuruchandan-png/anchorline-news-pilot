// Constants email can never change (needs a redeploy).
export const CONSTITUTION = {
  paperUrl: "https://paper-api.alpaca.markets",
  maxMarginMultiplier: 1,
  minPrice: 1,
  maxPositionPctCeiling: 25,
  minCashPctFloor: 2,
  maxHoldDaysCeiling: 10,
  maxOpenPositionsCeiling: 25,
  maxNewTradesPerDayCeiling: 20,
  reportAlwaysTo: "squad_1@pg27.mesaschool.co",
} as const;

export function assertPaper(url: string) {
  if (url.replace(/\/+$/, "") !== CONSTITUTION.paperUrl) throw new Error("Refusing to start: ALPACA_BASE_URL is not the paper URL");
}
