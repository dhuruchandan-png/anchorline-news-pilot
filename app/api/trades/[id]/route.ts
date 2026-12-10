import { NotFound, withErrors } from "@/lib/api";
import { getPilot } from "@/lib/getPilot";
import { tradeIdOf } from "@/lib/pilot";
export const dynamic = "force-dynamic";
export const GET = withErrors(async (_r, ctx) => {
  const id = tradeIdOf((await ctx.params).id), t = (await getPilot()).trades.find((x) => x.id === id);
  if (!t) throw new NotFound(`trade ${id} not found`);
  return t;
});
