"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Papa from "papaparse";
import { importContacts, type ImportRow } from "../actions";

type FieldKey = keyof ImportRow;

const FIELDS: { key: FieldKey; label: string; synonyms: string[] }[] = [
  { key: "name", label: "Owner name", synonyms: ["owner", "owner name", "name", "owner1", "owner 1", "contact", "contact name", "full name", "ownername"] },
  { key: "company", label: "Company / entity", synonyms: ["company", "entity", "llc", "business", "owner entity", "organization"] },
  { key: "phone", label: "Phone", synonyms: ["phone", "phone 1", "phone1", "mobile", "cell", "telephone", "phone number"] },
  { key: "phone2", label: "Phone 2", synonyms: ["phone 2", "phone2", "alt phone", "other phone", "office phone"] },
  { key: "email", label: "Email", synonyms: ["email", "e-mail", "email address"] },
  { key: "mailingAddress", label: "Mailing street", synonyms: ["mailing address", "mail address", "mailing street", "mail addr", "mailing addr", "mailing address 1", "mail address 1", "owner address", "mailing"] },
  { key: "mailingCity", label: "Mailing city", synonyms: ["mailing city", "mail city", "owner city"] },
  { key: "mailingState", label: "Mailing state", synonyms: ["mailing state", "mail state", "owner state", "mail st"] },
  { key: "mailingZip", label: "Mailing ZIP", synonyms: ["mailing zip", "mail zip", "owner zip", "mailing zip code", "mail zipcode"] },
  { key: "tier", label: "Priority tier", synonyms: ["tier", "priority", "priority tier", "rank", "grade"] },
  { key: "source", label: "Source", synonyms: ["source", "lead source"] },
  { key: "notes", label: "Notes", synonyms: ["notes", "note", "comments", "comment"] },
  { key: "propertyAddress", label: "Property address", synonyms: ["property address", "site address", "situs address", "situs", "property", "location", "site addr", "prop address", "address"] },
  { key: "propertyCity", label: "Property city", synonyms: ["property city", "site city", "situs city", "city"] },
  { key: "propertyZip", label: "Property ZIP", synonyms: ["property zip", "site zip", "situs zip", "zip", "zip code"] },
  { key: "propertyType", label: "Property type", synonyms: ["property type", "type", "use", "land use", "use code", "dor use"] },
  { key: "buildingSf", label: "Building SF", synonyms: ["building sf", "sf", "sqft", "square feet", "bldg sf", "gla", "heated area", "building size", "rba"] },
  { key: "landAcres", label: "Land acres", synonyms: ["acres", "land acres", "acreage", "lot acres"] },
  { key: "parcelId", label: "Parcel ID", synonyms: ["parcel", "parcel id", "folio", "pin", "apn", "strap", "parcel number"] },
];

const norm = (s: string) => s.toLowerCase().replace(/[_\-.#]/g, " ").replace(/\s+/g, " ").trim();

function autoMap(headers: string[]): Record<FieldKey, number | null> {
  const map = {} as Record<FieldKey, number | null>;
  const used = new Set<number>();
  const nh = headers.map(norm);
  // Exact synonym matches first, then "header contains synonym".
  for (const pass of ["exact", "contains"] as const) {
    for (const f of FIELDS) {
      if (map[f.key] != null) continue;
      for (const syn of f.synonyms) {
        const idx = nh.findIndex((h, i) => !used.has(i) && (pass === "exact" ? h === syn : h.includes(syn)));
        if (idx >= 0) {
          map[f.key] = idx;
          used.add(idx);
          break;
        }
      }
    }
  }
  for (const f of FIELDS) if (map[f.key] === undefined) map[f.key] = null;
  return map;
}

function cellToString(v: unknown): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).trim();
}

const BATCH = 500;

export function Importer() {
  const [fileName, setFileName] = useState<string | null>(null);
  const [sheets, setSheets] = useState<{ sheet: string; data: unknown[][] }[]>([]);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [headerRow, setHeaderRow] = useState(0);
  const [mapping, setMapping] = useState<Record<FieldKey, number | null> | null>(null);
  const [defaultSource, setDefaultSource] = useState("Tax roll");
  const [skipExisting, setSkipExisting] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<{ created: number; merged: number; properties: number; skipped: number } | null>(null);

  const data = useMemo(() => (sheets[sheetIdx]?.data ?? []).map((r) => r.map(cellToString)), [sheets, sheetIdx]);
  const headers = data[headerRow] ?? [];
  const body = useMemo(() => data.slice(headerRow + 1).filter((r) => r.some((c) => c !== "")), [data, headerRow]);

  const rows: ImportRow[] = useMemo(() => {
    if (!mapping) return [];
    return body.map((r) => {
      const o: ImportRow = {};
      for (const f of FIELDS) {
        const i = mapping[f.key];
        if (i != null) (o as Record<string, string>)[f.key] = r[i] ?? "";
      }
      return o;
    });
  }, [body, mapping]);

  const tierCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of rows) {
      const t = (r.tier ?? "").toString().trim().toUpperCase() || "(blank)";
      c[t] = (c[t] ?? 0) + 1;
    }
    return c;
  }, [rows]);

  const owners = useMemo(() => {
    const s = new Set<string>();
    for (const r of rows) {
      const n = (r.name || r.company || "").toString().toLowerCase().trim();
      if (n) s.add(`${n}|${(r.mailingAddress ?? "").toString().toLowerCase().trim()}`);
    }
    return s.size;
  }, [rows]);

  async function onFile(file: File) {
    setError(null);
    setResult(null);
    setFileName(file.name);
    try {
      let parsed: { sheet: string; data: unknown[][] }[];
      if (/\.csv$|\.txt$/i.test(file.name)) {
        const text = await file.text();
        const res = Papa.parse<string[]>(text, { skipEmptyLines: "greedy" });
        parsed = [{ sheet: file.name, data: res.data }];
      } else if (/\.xlsx$/i.test(file.name)) {
        const { default: readExcelFile } = await import("read-excel-file/browser");
        parsed = (await readExcelFile(file)) as { sheet: string; data: unknown[][] }[];
      } else {
        throw new Error("Please choose a .csv or .xlsx file (re-save .xls files as .xlsx).");
      }
      if (!parsed.length || !parsed[0].data.length) throw new Error("The file looks empty.");
      setSheets(parsed);
      setSheetIdx(0);
      setHeaderRow(0);
      setMapping(autoMap(parsed[0].data[0].map(cellToString)));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSheets([]);
      setMapping(null);
    }
  }

  function remap(sheet: number, hdr: number) {
    const d = (sheets[sheet]?.data ?? []).map((r) => r.map(cellToString));
    setMapping(autoMap(d[hdr] ?? []));
  }

  async function runImport() {
    if (!rows.length) return;
    setError(null);
    setProgress({ done: 0, total: rows.length });
    const totals = { created: 0, merged: 0, properties: 0, skipped: 0 };
    try {
      for (let i = 0; i < rows.length; i += BATCH) {
        const r = await importContacts(rows.slice(i, i + BATCH), {
          defaultSource: defaultSource.trim() || null,
          // After the first batch, always merge into owners already imported so owners that
          // span a batch boundary don't get duplicated.
          skipExisting: skipExisting || i > 0,
        });
        totals.created += r.created;
        totals.merged += r.merged;
        totals.properties += r.properties;
        totals.skipped += r.skipped;
        setProgress({ done: Math.min(i + BATCH, rows.length), total: rows.length });
      }
      setResult(totals);
    } catch (e) {
      setError(`Import stopped: ${e instanceof Error ? e.message : String(e)}. Rows before this batch were saved.`);
    } finally {
      setProgress(null);
    }
  }

  if (result) {
    return (
      <div className="card card-pad space-y-3">
        <h2 className="h2">Import complete</h2>
        <ul className="text-sm">
          <li><b>{result.created.toLocaleString()}</b> new contacts</li>
          <li><b>{result.merged.toLocaleString()}</b> rows merged into an existing owner</li>
          <li><b>{result.properties.toLocaleString()}</b> properties attached</li>
          {result.skipped > 0 && <li><b>{result.skipped}</b> rows skipped (no name or company)</li>}
        </ul>
        <div className="flex gap-2">
          <Link href="/contacts" className="btn-primary">View contacts</Link>
          <button className="btn-secondary" onClick={() => { setResult(null); setSheets([]); setMapping(null); setFileName(null); }}>Import another file</button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="card card-pad">
        <label className="label" htmlFor="file">Spreadsheet</label>
        <input id="file" type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="block w-full text-sm" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        {fileName && <p className="muted mt-2">{fileName}: {body.length.toLocaleString()} data rows</p>}
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      </div>

      {mapping && (
        <>
          <div className="card card-pad grid gap-3 sm:grid-cols-3">
            {sheets.length > 1 && (
              <div>
                <label className="label">Sheet</label>
                <select className="input" value={sheetIdx} onChange={(e) => { const s = Number(e.target.value); setSheetIdx(s); setHeaderRow(0); remap(s, 0); }}>
                  {sheets.map((s, i) => <option key={i} value={i}>{s.sheet}</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="label">Header row</label>
              <select className="input" value={headerRow} onChange={(e) => { const h = Number(e.target.value); setHeaderRow(h); remap(sheetIdx, h); }}>
                {data.slice(0, 10).map((r, i) => <option key={i} value={i}>Row {i + 1}: {r.filter(Boolean).slice(0, 3).join(", ")}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Source for rows without one</label>
              <input className="input" value={defaultSource} onChange={(e) => setDefaultSource(e.target.value)} />
            </div>
          </div>

          <div className="card card-pad">
            <h2 className="h2 mb-3">Column mapping</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {FIELDS.map((f) => (
                <div key={f.key}>
                  <label className="label">{f.label}</label>
                  <select
                    className={`input ${mapping[f.key] != null ? "border-brand-500" : ""}`}
                    value={mapping[f.key] ?? ""}
                    onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value === "" ? null : Number(e.target.value) })}
                  >
                    <option value="">— not imported —</option>
                    {headers.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                  </select>
                </div>
              ))}
            </div>
            {mapping.name == null && mapping.company == null && (
              <p className="mt-3 text-sm text-red-600">Map at least Owner name or Company, or every row will be skipped.</p>
            )}
          </div>

          <div className="card card-pad space-y-3">
            <h2 className="h2">Preview</h2>
            <p className="text-sm">
              {rows.length.toLocaleString()} rows → about <b>{owners.toLocaleString()}</b> owners.{" "}
              Tiers: {Object.entries(tierCounts).sort().map(([t, n]) => `${t}: ${n.toLocaleString()}`).join(" · ")}
            </p>
            {mapping.tier != null && Object.keys(tierCounts).some((t) => !["A", "B", "C", "1", "2", "3", "(blank)"].includes(t) && !/^TIER\s*[ABC]$/.test(t)) && (
              <p className="text-sm text-amber-700">Some tier values aren&apos;t A/B/C (or 1/2/3 / &quot;Tier A&quot;). Those rows will import with no tier.</p>
            )}
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>{FIELDS.filter((f) => mapping[f.key] != null).map((f) => <th key={f.key}>{f.label}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.slice(0, 8).map((r, i) => (
                    <tr key={i}>{FIELDS.filter((f) => mapping[f.key] != null).map((f) => <td key={f.key} className="whitespace-nowrap">{String(r[f.key] ?? "")}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={skipExisting} onChange={(e) => setSkipExisting(e.target.checked)} className="h-4 w-4" />
              Merge into owners already in the database (same name and mailing address) instead of creating duplicates
            </label>
            <div className="flex items-center justify-end gap-3">
              {progress && <span className="muted">Importing {progress.done.toLocaleString()} / {progress.total.toLocaleString()}…</span>}
              <button className="btn-primary" disabled={!!progress || rows.length === 0} onClick={runImport}>
                Import {rows.length.toLocaleString()} rows
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
