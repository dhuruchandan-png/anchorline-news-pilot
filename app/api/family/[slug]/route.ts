import { NotFound, withErrors } from "@/lib/api";
import { getPilot } from "@/lib/getPilot";
export const dynamic = "force-dynamic";
export const GET = withErrors(async (_r, ctx) => {
  const { slug } = await ctx.params, p = await getPilot(), f = p.families.find((x) => x.slug === slug);
  if (!f) throw new NotFound("family not found");
  return { ...f, value: p.EQUITY * f.share, start: p.START * f.share }; // no other family's data, no costs
});
