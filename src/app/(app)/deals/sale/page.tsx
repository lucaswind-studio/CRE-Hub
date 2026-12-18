import { Pipeline } from "@/components/Pipeline";

export const metadata = { title: "Sales pipeline" };

export default async function Page({ searchParams }: { searchParams: Promise<{ stage?: string; dead?: string }> }) {
  const sp = await searchParams;
  return <Pipeline kind="sale" stage={sp.stage} showDead={sp.dead === "1" || sp.stage === "dead"} />;
}
