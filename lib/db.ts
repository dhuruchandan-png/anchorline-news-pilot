import { neon, neonConfig } from "@neondatabase/serverless";
// Server-side only. DATABASE_URL = Neon pooled connection string.
// A scaled-to-zero Neon compute can time out the first request while waking; retry network errors with backoff.
neonConfig.fetchFunction = async (input: RequestInfo | URL, init?: RequestInit) => {
  for (let i = 0; ; i++) {
    try { return await fetch(input, init); }
    catch (e) { if (i >= 2) throw e; console.warn("neon fetch retry", i + 1, String(e)); await new Promise((r) => setTimeout(r, 600 * (i + 1))); }
  }
};
export const hasDb = () => !!process.env.DATABASE_URL;
export const sql = () => { if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set"); return neon(process.env.DATABASE_URL); };
