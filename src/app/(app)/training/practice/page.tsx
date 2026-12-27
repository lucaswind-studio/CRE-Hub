import { redirect } from "next/navigation";
import { CardPractice } from "@/components/training/CardPractice";
import { isModuleKey, moduleName } from "@/lib/training";
import { buildCardPractice } from "@/lib/training-data";

export const metadata = { title: "Practice" };

export default async function PracticePage({ searchParams }: { searchParams: Promise<{ module?: string; type?: string }> }) {
  const { module: key, type = "cards" } = await searchParams;
  if (!isModuleKey(key) || type !== "cards") redirect("/training");
  const items = await buildCardPractice(key);
  if (items.length === 0) redirect("/training");
  return <CardPractice key={key} title={moduleName(key)} initialItems={items} />;
}
