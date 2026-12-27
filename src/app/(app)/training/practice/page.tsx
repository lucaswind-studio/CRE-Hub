import { redirect } from "next/navigation";
import { PracticeSession } from "@/components/training/PracticeSession";
import { isModuleKey, moduleName } from "@/lib/training";
import { buildCardPractice, buildMathPractice } from "@/lib/training-data";

export const metadata = { title: "Practice" };

const TYPES = {
  cards: { label: "Cards", build: buildCardPractice },
  math: { label: "Math", build: buildMathPractice },
};

export default async function PracticePage({ searchParams }: { searchParams: Promise<{ module?: string; type?: string }> }) {
  const { module: key, type = "cards" } = await searchParams;
  if (!isModuleKey(key) || (type !== "cards" && type !== "math")) redirect("/training");
  const items = await TYPES[type].build(key);
  if (items.length === 0) redirect("/training");
  return <PracticeSession key={`${key}:${type}`} title={`${moduleName(key)}: ${TYPES[type].label}`} initialItems={items} />;
}
