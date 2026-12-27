import { TermForm } from "@/components/training/TermForm";
import { safeReturnTo } from "@/lib/return-to";

export const metadata = { title: "New training term" };

export default async function NewTermPage({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  const { returnTo } = await searchParams;
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="h1">New training term</h1>
      <TermForm id={null} returnTo={safeReturnTo(returnTo, "/training/terms")} />
    </div>
  );
}
