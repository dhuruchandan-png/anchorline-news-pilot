import { notFound } from "next/navigation";
import { FamilyView } from "@/components/OtherViews";
import { getPilot } from "@/lib/getPilot";
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, f = (await getPilot()).families.find((x) => x.slug === slug);
  if (!f) notFound();
  return <FamilyView name={f.name} share={f.share} />;
}
