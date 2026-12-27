import {
  pgTable,
  serial,
  text,
  integer,
  doublePrecision,
  date,
  boolean,
  timestamp,
  jsonb,
  index,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
};

export const contacts = pgTable(
  "contacts",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    company: text("company"),
    phone: text("phone"),
    phone2: text("phone2"),
    email: text("email"),
    mailingAddress: text("mailing_address"),
    mailingCity: text("mailing_city"),
    mailingState: text("mailing_state"),
    mailingZip: text("mailing_zip"),
    tier: text("tier"), // 'A' | 'B' | 'C' | null
    source: text("source"),
    notes: text("notes"),
    ...timestamps,
  },
  (t) => [index("contacts_tier_idx").on(t.tier), index("contacts_name_idx").on(t.name)],
);

export const contactProperties = pgTable(
  "contact_properties",
  {
    id: serial("id").primaryKey(),
    contactId: integer("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    address: text("address").notNull(),
    city: text("city"),
    state: text("state"),
    zip: text("zip"),
    propertyType: text("property_type"),
    buildingSf: doublePrecision("building_sf"),
    landAcres: doublePrecision("land_acres"),
    parcelId: text("parcel_id"),
    notes: text("notes"),
  },
  (t) => [index("contact_properties_contact_idx").on(t.contactId)],
);

export const conversations = pgTable(
  "conversations",
  {
    id: serial("id").primaryKey(),
    contactId: integer("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    summary: text("summary").notNull(),
    nextFollowUp: date("next_follow_up"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("conversations_contact_idx").on(t.contactId)],
);

export const deals = pgTable(
  "deals",
  {
    id: serial("id").primaryKey(),
    kind: text("kind").notNull(), // 'lease' | 'sale'
    name: text("name"),
    propertyAddress: text("property_address").notNull(),
    stage: text("stage").notNull(),
    squareFeet: doublePrecision("square_feet"),
    contactId: integer("contact_id").references(() => contacts.id, { onDelete: "set null" }),
    notes: text("notes"),
    expectedCommission: doublePrecision("expected_commission"),
    // leasing
    tenant: text("tenant"),
    landlord: text("landlord"),
    askingRatePsf: doublePrecision("asking_rate_psf"),
    leaseType: text("lease_type"), // NNN | Gross | Modified Gross
    termMonths: integer("term_months"),
    escalationPct: doublePrecision("escalation_pct"),
    commissionStructure: text("commission_structure"),
    // sale
    buyer: text("buyer"),
    seller: text("seller"),
    askingPrice: doublePrecision("asking_price"),
    capRate: doublePrecision("cap_rate"),
    noi: doublePrecision("noi"),
    commissionPct: doublePrecision("commission_pct"),
    // saved analyzer inputs
    analysis: jsonb("analysis"),
    ...timestamps,
  },
  (t) => [index("deals_kind_stage_idx").on(t.kind, t.stage)],
);

export const dealDates = pgTable(
  "deal_dates",
  {
    id: serial("id").primaryKey(),
    dealId: integer("deal_id")
      .notNull()
      .references(() => deals.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    date: date("date").notNull(),
    done: boolean("done").default(false).notNull(),
  },
  (t) => [index("deal_dates_deal_idx").on(t.dealId)],
);

export const dealActivity = pgTable(
  "deal_activity",
  {
    id: serial("id").primaryKey(),
    dealId: integer("deal_id")
      .notNull()
      .references(() => deals.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("deal_activity_deal_idx").on(t.dealId)],
);

export const followUps = pgTable(
  "follow_ups",
  {
    id: serial("id").primaryKey(),
    dueDate: date("due_date").notNull(),
    title: text("title").notNull(),
    contactId: integer("contact_id").references(() => contacts.id, { onDelete: "cascade" }),
    dealId: integer("deal_id").references(() => deals.id, { onDelete: "cascade" }),
    conversationId: integer("conversation_id").references(() => conversations.id, {
      onDelete: "set null",
    }),
    doneAt: timestamp("done_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("follow_ups_open_idx").on(t.doneAt, t.dueDate)],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

// ---------- Training (kept separate: no links to contacts, deals or follow-ups) ----------

export const trainingCards = pgTable(
  "training_cards",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").unique(), // starter cards only; null for terms the user added
    module: text("module").notNull(), // 'leasing' | 'sales' | 'owners' | 'buildings'
    term: text("term").notNull(),
    definition: text("definition"), // null = "Needs a definition", not quizzed
    applyQuestion: text("apply_question"),
    applyAnswer: text("apply_answer"),
    heardWhere: text("heard_where"),
    isCustom: boolean("is_custom").default(false).notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("training_cards_module_idx").on(t.module)],
);

export const trainingProgress = pgTable(
  "training_progress",
  {
    id: serial("id").primaryKey(),
    itemKey: text("item_key").notNull().unique(), // 'card:12' | 'drill:noi' | 'scenario:not-selling'
    box: integer("box").default(1).notNull(), // 1–5
    dueDate: date("due_date").notNull(),
    timesSeen: integer("times_seen").default(0).notNull(),
    timesRight: integer("times_right").default(0).notNull(),
    lastSeenDate: date("last_seen_date"),
    ...timestamps,
  },
  (t) => [index("training_progress_due_idx").on(t.dueDate)],
);

export const trainingAttempts = pgTable(
  "training_attempts",
  {
    id: serial("id").primaryKey(),
    clientId: text("client_id").notNull().unique(), // made in the browser, so a retry can't save twice
    itemKey: text("item_key").notNull(),
    module: text("module").notNull(),
    date: date("date").notNull(), // New York date
    mode: text("mode").notNull(), // 'daily' | 'practice'
    correct: boolean("correct").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("training_attempts_date_idx").on(t.date), index("training_attempts_item_idx").on(t.itemKey)],
);
