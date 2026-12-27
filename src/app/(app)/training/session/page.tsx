import { PracticeSession } from "@/components/training/PracticeSession";
import { buildSession } from "@/lib/training-data";

export const metadata = { title: "Today's session" };

export default async function SessionPage() {
  const { items, ...daily } = await buildSession();
  return <PracticeSession title="Today's session" initialItems={items} daily={daily} />;
}
