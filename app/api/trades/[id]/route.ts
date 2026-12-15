import { NotFound, withErrors } from "@/lib/api";
import { getPilot } from "@/lib/getPilot";
import { findTrade } from "@/lib/pilot";
import { findUnfilled, unfilledNote } from "@/lib/unfilled";
export const dynamic = "force-dynamic";
export const GET = withErrors(async (_r, ctx) => {
  const key = (await ctx.params).id, t = findTrade((await getPilot()).trades, key);
  if (t) return t;
  const u = await findUnfilled(key);
  if (!u) throw new NotFound(`trade ${key} not found`);
  return { ...u, open: false, filled: false, note: unfilledNote(u) };
});
