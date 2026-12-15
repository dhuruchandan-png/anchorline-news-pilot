import { cache } from "react";
import { demoPilot } from "./demo";
import { hasDb, readWithTimeout } from "./db";
import { emptyLivePilot, getLivePilot } from "./live";
import type { Pilot } from "./pilot";

let lastGood: Pilot | null = null; // shortcut: per server instance, so a cold instance that fails has nothing to show; upgrade if that ever happens

/** demo=true (or NEXT_PUBLIC_DEMO≠0) → sample data; otherwise Neon. A failed read is shown as `delayed`, never as fake data. */
export const getPilot = cache(async (demo = process.env.NEXT_PUBLIC_DEMO !== "0"): Promise<Pilot> => {
  if (process.env.NODE_ENV !== "production" && process.env.DECK_PREVIEW === "empty") return emptyLivePilot(false); // local look at the no-trades-yet state
  if (demo) return demoPilot();
  if (!hasDb()) return emptyLivePilot(true);
  try { return (lastGood = await readWithTimeout(() => getLivePilot())); }
  catch (e) { console.error("getPilot: live read failed", e); return lastGood ? { ...lastGood, delayed: true } : emptyLivePilot(true); } // the last real numbers, marked delayed, never made-up ones
});
