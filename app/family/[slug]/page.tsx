import { notFound } from "next/navigation";
import { FamilyView } from "@/components/OtherViews";
import { FAMILIES } from "@/lib/data";
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, f = FAMILIES.find((x) => x.slug === slug);
  if (!f) notFound();
  return <FamilyView name={f.name} share={f.share} />;
}
