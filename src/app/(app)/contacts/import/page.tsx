import Link from "next/link";
import { Importer } from "./Importer";

export const metadata = { title: "Import contacts" };

export default function ImportPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <Link href="/contacts" className="text-sm text-brand-600">← Contacts</Link>
        <h1 className="h1 mt-1">Import owners from CSV or Excel</h1>
        <p className="muted mt-1">
          Choose a .csv or .xlsx file, check how its columns map, preview, then import. Rows that share an owner name and
          mailing address become one contact with several properties. Older .xls files: save as .xlsx or .csv first.
        </p>
      </div>
      <Importer />
    </div>
  );
}
