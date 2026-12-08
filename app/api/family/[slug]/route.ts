import { NotFound, withErrors } from "@/lib/api";
import { EQUITY, FAMILIES, START } from "@/lib/data";
export const GET = withErrors(async (_r, ctx) => {
  const { slug } = await ctx.params, f = FAMILIES.find((x) => x.slug === slug);
  if (!f) throw new NotFound("family not found");
  return { ...f, value: EQUITY * f.share, start: START * f.share }; // no other family's data, no costs
});
