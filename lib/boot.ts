import { assertPaper } from "./constitution";

export type Boot = { ok: boolean; alpaca: boolean; gemini: boolean; gmail: boolean; missing: string[] };
/** Runs on every job. A wrong Alpaca URL is fatal; missing keys degrade (no keys = no entries, no mail) and are reported, never hidden. */
export function boot(env: Record<string, string | undefined> = process.env): Boot {
  const base = env.ALPACA_BASE_URL ?? "https://paper-api.alpaca.markets";
  assertPaper(base);
  const has = (...k: string[]) => k.every((x) => !!env[x]);
  const alpaca = has("ALPACA_KEY_ID", "ALPACA_SECRET_KEY"), gemini = has("GEMINI_API_KEY"), gmail = has("GMAIL_USER", "GMAIL_APP_PASSWORD") || has("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET");
  const missing = [...(alpaca ? [] : ["ALPACA_KEY_ID/ALPACA_SECRET_KEY"]), ...(gemini ? [] : ["GEMINI_API_KEY"]), ...(gmail ? [] : ["GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET (or GMAIL_USER/GMAIL_APP_PASSWORD)"]), ...(has("DATABASE_URL") ? [] : ["DATABASE_URL"])];
  return { ok: alpaca && has("DATABASE_URL"), alpaca, gemini, gmail, missing };
}
