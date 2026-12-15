import { neon, neonConfig } from "@neondatabase/serverless";
// Server-side only. DATABASE_URL = Neon pooled connection string.
// A scaled-to-zero Neon compute can time out the first request while waking; retry network errors with backoff.
neonConfig.fetchFunction = async (input: RequestInfo | URL, init?: RequestInit) => {
  for (let i = 0; ; i++) {
    try { return await fetch(input, init); }
    catch (e) { if (i >= 2) throw e; console.warn("neon fetch retry", i + 1, String(e)); await new Promise((r) => setTimeout(r, 600 * (i + 1))); }
  }
};
/** Dashboard reads only, never writes (a retried write could run twice). One hung Neon request used to hold every page for over a minute: each try is cut at `ms` and the read is tried again. */
export async function readWithTimeout<T>(fn: () => Promise<T>, ms = 6000, tries = 2): Promise<T> {
  for (let i = 1; ; i++) {
    const t0 = Date.now(); let timer: ReturnType<typeof setTimeout> | undefined;
    try { return await Promise.race([fn(), new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Error(`read timed out after ${ms} ms`)), ms); })]); }
    catch (e) { if (i >= tries) throw e; console.warn("dashboard read retry", i, String(e)); }
    finally { clearTimeout(timer); if (Date.now() - t0 > 2000) console.warn("slow dashboard read", Date.now() - t0, "ms"); }
  }
}
export const hasDb = () => !!process.env.DATABASE_URL;
export const sql = () => { if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set"); return neon(process.env.DATABASE_URL); };
