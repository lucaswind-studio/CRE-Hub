"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, contacts, contactProperties, conversations, followUps } from "@/db";
import { requireAuth } from "@/lib/auth";
import { parseNum, str, todayISO } from "@/lib/format";

function contactFields(fd: FormData) {
  const tier = str(fd.get("tier"));
  return {
    name: str(fd.get("name")) ?? "",
    company: str(fd.get("company")),
    phone: str(fd.get("phone")),
    phone2: str(fd.get("phone2")),
    email: str(fd.get("email")),
    mailingAddress: str(fd.get("mailingAddress")),
    mailingCity: str(fd.get("mailingCity")),
    mailingState: str(fd.get("mailingState")),
    mailingZip: str(fd.get("mailingZip")),
    tier: tier && ["A", "B", "C"].includes(tier) ? tier : null,
    source: str(fd.get("source")),
    notes: str(fd.get("notes")),
  };
}

export async function createContact(fd: FormData) {
  await requireAuth();
  const f = contactFields(fd);
  if (!f.name) f.name = f.company ?? "Unnamed";
  const [row] = await db.insert(contacts).values(f).returning({ id: contacts.id });
  const address = str(fd.get("propertyAddress"));
  if (address) {
    await db.insert(contactProperties).values({
      contactId: row.id,
      address,
      city: str(fd.get("propertyCity")),
    });
  }
  revalidatePath("/contacts");
  redirect(`/contacts/${row.id}`);
}

export async function updateContact(id: number, fd: FormData) {
  await requireAuth();
  const f = contactFields(fd);
  if (!f.name) f.name = f.company ?? "Unnamed";
  await db.update(contacts).set({ ...f, updatedAt: new Date() }).where(eq(contacts.id, id));
  revalidatePath(`/contacts/${id}`);
  redirect(`/contacts/${id}`);
}

export async function deleteContact(id: number) {
  await requireAuth();
  await db.delete(contacts).where(eq(contacts.id, id));
  revalidatePath("/contacts");
  redirect("/contacts");
}

export async function addProperty(contactId: number, fd: FormData) {
  await requireAuth();
  const address = str(fd.get("address"));
  if (!address) return;
  await db.insert(contactProperties).values({
    contactId,
    address,
    city: str(fd.get("city")),
    state: str(fd.get("state")),
    zip: str(fd.get("zip")),
    propertyType: str(fd.get("propertyType")),
    buildingSf: parseNum(fd.get("buildingSf")),
    landAcres: parseNum(fd.get("landAcres")),
    parcelId: str(fd.get("parcelId")),
    notes: str(fd.get("notes")),
  });
  revalidatePath(`/contacts/${contactId}`);
}

export async function deleteProperty(contactId: number, propertyId: number) {
  await requireAuth();
  await db
    .delete(contactProperties)
    .where(and(eq(contactProperties.id, propertyId), eq(contactProperties.contactId, contactId)));
  revalidatePath(`/contacts/${contactId}`);
}

export async function logConversation(contactId: number, fd: FormData) {
  await requireAuth();
  const summary = str(fd.get("summary"));
  if (!summary) return;
  const date = str(fd.get("date")) ?? todayISO();
  const nextFollowUp = str(fd.get("nextFollowUp"));
  await db.transaction(async (tx) => {
    const [conv] = await tx
      .insert(conversations)
      .values({ contactId, date, summary, nextFollowUp })
      .returning({ id: conversations.id });
    if (fd.get("closeOpen") === "on") {
      // Logging a new touch usually resolves the follow-ups that prompted it.
      await tx
        .update(followUps)
        .set({ doneAt: new Date() })
        .where(and(eq(followUps.contactId, contactId), sql`${followUps.doneAt} is null`));
    }
    if (nextFollowUp) {
      const [c] = await tx.select({ name: contacts.name }).from(contacts).where(eq(contacts.id, contactId));
      await tx.insert(followUps).values({
        contactId,
        conversationId: conv.id,
        dueDate: nextFollowUp,
        title: str(fd.get("followUpTitle")) ?? `Follow up with ${c?.name ?? "contact"}`,
      });
    }
  });
  revalidatePath(`/contacts/${contactId}`);
  revalidatePath("/");
  revalidatePath("/follow-ups");
}

export async function deleteConversation(contactId: number, conversationId: number) {
  await requireAuth();
  await db
    .delete(conversations)
    .where(and(eq(conversations.id, conversationId), eq(conversations.contactId, contactId)));
  revalidatePath(`/contacts/${contactId}`);
}

// ---------- Import ----------

export type ImportRow = {
  name?: string | null;
  company?: string | null;
  phone?: string | null;
  phone2?: string | null;
  email?: string | null;
  mailingAddress?: string | null;
  mailingCity?: string | null;
  mailingState?: string | null;
  mailingZip?: string | null;
  tier?: string | null;
  source?: string | null;
  notes?: string | null;
  propertyAddress?: string | null;
  propertyCity?: string | null;
  propertyZip?: string | null;
  propertyType?: string | null;
  buildingSf?: string | number | null;
  landAcres?: string | number | null;
  parcelId?: string | null;
};

const clean = (v: unknown) => {
  if (v == null) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
};

const normTier = (v: unknown) => {
  const s = clean(v)?.toUpperCase();
  if (!s) return null;
  const m = s.match(/^(?:TIER\s*)?([ABC])\b/) ?? s.match(/^([123])$/);
  if (!m) return null;
  return ({ "1": "A", "2": "B", "3": "C" } as Record<string, string>)[m[1]] ?? m[1];
};

const key = (name: string, addr: string | null) =>
  `${name.toLowerCase().replace(/\s+/g, " ").trim()}|${(addr ?? "").toLowerCase().replace(/\s+/g, " ").trim()}`;

/**
 * Imports one batch of rows. Rows that share an owner (same name + mailing address)
 * become ONE contact with several properties. With skipExisting, owners already
 * in the database get the new property attached instead of a duplicate contact.
 */
export async function importContacts(rows: ImportRow[], opts: { defaultSource: string | null; skipExisting: boolean }) {
  await requireAuth();
  if (!Array.isArray(rows) || rows.length > 2000) throw new Error("Send at most 2,000 rows per batch");

  let created = 0;
  let merged = 0;
  let properties = 0;
  let skipped = 0;

  await db.transaction(async (tx) => {
    const existing = new Map<string, number>();
    if (opts.skipExisting) {
      const names = [...new Set(rows.map((r) => clean(r.name) ?? clean(r.company)).filter(Boolean) as string[])];
      for (let i = 0; i < names.length; i += 500) {
        const found = await tx
          .select({ id: contacts.id, name: contacts.name, addr: contacts.mailingAddress })
          .from(contacts)
          .where(inArray(contacts.name, names.slice(i, i + 500)));
        for (const f of found) existing.set(key(f.name, f.addr), f.id);
      }
    }

    for (const r of rows) {
      const name = clean(r.name) ?? clean(r.company);
      if (!name) {
        skipped++;
        continue;
      }
      const k = key(name, clean(r.mailingAddress));
      let id = existing.get(k);
      if (id == null) {
        const [row] = await tx
          .insert(contacts)
          .values({
            name,
            company: clean(r.company),
            phone: clean(r.phone),
            phone2: clean(r.phone2),
            email: clean(r.email),
            mailingAddress: clean(r.mailingAddress),
            mailingCity: clean(r.mailingCity),
            mailingState: clean(r.mailingState),
            mailingZip: clean(r.mailingZip),
            tier: normTier(r.tier),
            source: clean(r.source) ?? opts.defaultSource,
            notes: clean(r.notes),
          })
          .returning({ id: contacts.id });
        id = row.id;
        existing.set(k, id);
        created++;
      } else {
        merged++;
      }
      const addr = clean(r.propertyAddress);
      if (addr) {
        await tx.insert(contactProperties).values({
          contactId: id,
          address: addr,
          city: clean(r.propertyCity),
          zip: clean(r.propertyZip),
          propertyType: clean(r.propertyType),
          buildingSf: parseNum(r.buildingSf),
          landAcres: parseNum(r.landAcres),
          parcelId: clean(r.parcelId),
        });
        properties++;
      }
    }
  });

  revalidatePath("/contacts");
  return { created, merged, properties, skipped };
}

export async function searchContacts(q: string) {
  await requireAuth();
  const term = q.trim();
  if (term.length < 2) return [];
  const like = `%${term}%`;
  const { or, ilike, asc } = await import("drizzle-orm");
  return db
    .select({ id: contacts.id, name: contacts.name, company: contacts.company, tier: contacts.tier })
    .from(contacts)
    .where(or(ilike(contacts.name, like), ilike(contacts.company, like)))
    .orderBy(asc(contacts.name))
    .limit(10);
}
