// Application users and allowlist (ADR-004, modelo-datos §2). Credentials and sessions live in Supabase Auth.
// Business tables (Sprint 003, sprint-003.md §5.1): contacts, identifiers, opportunities and system activities.
// Sprint 004 (sprint-004.md §5.1): follow-up dates, closing as perdida and manual activity types.
// Sprint 005 (sprint-005.md §3.1): crisp_session_id and the webhook tables.
// Sprint 007 (sprint-007.md §2): signup columns of contacts, sales and attributions (DC-12, DC-13).
import { sql } from "drizzle-orm";
import { boolean, check, index, integer, jsonb, numeric, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { CrispInsights } from "../integrations/crisp-insights";

export const users = pgTable(
  "users",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text("name"),
    // Normalized (trimmed, lower case) corporate address; the allowlist key until google_sub is linked.
    email: text("email").notNull().unique(),
    emailVerified: timestamp("email_verified", { mode: "date" }),
    image: text("image"),
    // Supabase Auth user id (auth.users.id), linked when the user sets a password from the email link; required to match afterwards.
    authUserId: uuid("auth_user_id").unique(),
    role: text("role", { enum: ["admin", "user"] })
      .notNull()
      .default("user"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("users_role_check", sql`${t.role} in ('admin', 'user')`)],
);

export const opportunityStage = pgEnum("opportunity_stage", ["nueva", "contactada", "en_negociacion", "ganada", "perdida"]);
export const opportunitySource = pgEnum("opportunity_source", ["manual", "crisp"]);
export const contactIdentifierType = pgEnum("contact_identifier_type", ["email", "phone"]);
export const activityKind = pgEnum("activity_kind", ["manual", "system"]);
// Manual types are follow-ups (R-03); next_contact_changed, closed_lost and reopened are system types (sprint-004.md §5.2).
export const MANUAL_ACTIVITY_TYPES = ["nota", "llamada", "correo", "mensaje", "reunion", "otra"] as const;
export const activityType = pgEnum("activity_type", [
  "created",
  "stage_changed",
  "owner_changed",
  ...MANUAL_ACTIVITY_TYPES,
  "next_contact_changed",
  "closed_lost",
  "reopened",
  "signed_up",
  "purchase_attributed",
]);
// Literal SQL lists: constraints compare type::text (new enum values cannot be used as enum inside the migration
// transaction, sprint-004.md §5.1.1) and partial indexes need literal stages to be provable by the planner (§5.4).
const sqlList = (values: readonly string[]) => sql.raw(values.map((v) => `'${v}'`).join(", "));
export const OPEN_STAGE_LIST = sqlList(["nueva", "contactada", "en_negociacion"]);
const MANUAL_TYPE_LIST = sqlList(MANUAL_ACTIVITY_TYPES);

const createdAt = () => timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow();
const userRef = (name: string) => text(name).references(() => users.id, { onDelete: "restrict" });

export const contacts = pgTable(
  "contacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    displayName: text("display_name").notNull(),
    company: text("company"),
    // Sprint 007: the source-system account (unchanged, Esp. §6) and the earliest signup; the type registrado is derived.
    externalAccountId: text("external_account_id"),
    signedUpAt: timestamp("signed_up_at", { mode: "date", withTimezone: true }),
    version: integer("version").notNull().default(1),
    createdBy: userRef("created_by"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("contacts_display_name_check", sql`char_length(btrim(${t.displayName})) between 1 and 200`),
    check("contacts_external_account_id_check", sql`${t.externalAccountId} is null or char_length(${t.externalAccountId}) between 1 and 100`),
    uniqueIndex("contacts_external_account_id_key").on(t.externalAccountId),
    check("contacts_company_check", sql`${t.company} is null or char_length(${t.company}) <= 200`),
    check("contacts_version_check", sql`${t.version} >= 1`),
    index("contacts_created_at_idx").on(t.createdAt),
  ],
);

// One normalized identifier belongs to exactly one contact (R-06); contacts are never matched by name.
export const contactIdentifiers = pgTable(
  "contact_identifiers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contactId: uuid("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "restrict" }),
    type: contactIdentifierType("type").notNull(),
    valueNormalized: text("value_normalized").notNull(),
    isPrimary: boolean("is_primary").notNull().default(false),
    source: text("source").notNull().default("manual"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("contact_identifiers_type_value_key").on(t.type, t.valueNormalized),
    uniqueIndex("contact_identifiers_primary_key").on(t.contactId, t.type).where(sql`${t.isPrimary}`),
    index("contact_identifiers_contact_id_idx").on(t.contactId),
    // sprint-003.md §5.1.1: exactly one @, no whitespace, at most 254 characters, already normalized.
    check(
      "contact_identifiers_email_check",
      sql`${t.type} <> 'email' or (${t.valueNormalized} = lower(btrim(${t.valueNormalized})) and char_length(${t.valueNormalized}) <= 254 and ${t.valueNormalized} ~ '^[^[:space:]@]+@[^[:space:]@]+$')`,
    ),
    // E.164 (R-19); the Mexican rules live in normalizePhone.
    check("contact_identifiers_phone_check", sql`${t.type} <> 'phone' or ${t.valueNormalized} ~ '^\\+[1-9][0-9]{7,14}$'`),
  ],
);

export const opportunities = pgTable(
  "opportunities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contactId: uuid("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    stage: opportunityStage("stage").notNull().default("nueva"),
    ownerUserId: userRef("owner_user_id"),
    source: opportunitySource("source").notNull().default("manual"),
    // Follow-ups (sprint-004.md §5.1): instants in UTC; last_followup_at is denormalized from the latest manual activity.
    nextContactAt: timestamp("next_contact_at", { mode: "date", withTimezone: true }),
    lastFollowupAt: timestamp("last_followup_at", { mode: "date", withTimezone: true }),
    lostReason: text("lost_reason"),
    lostAt: timestamp("lost_at", { mode: "date", withTimezone: true }),
    wonAt: timestamp("won_at", { mode: "date", withTimezone: true }),
    // Sprint 005 (DC-11): the Crisp conversation, unique in any stage; present exactly when source = crisp.
    crispSessionId: text("crisp_session_id"),
    // Commercial snapshot from the first «Datos CRM» press (source-system-api-catalog.md §5–§6): the site, for the link to
    // the conversation, and the validated AI extraction. Both only on Crisp opportunities.
    crispWebsiteId: text("crisp_website_id"),
    crispInsights: jsonb("crisp_insights").$type<CrispInsights>(),
    version: integer("version").notNull().default(1),
    createdBy: userRef("created_by"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("opportunities_title_check", sql`char_length(btrim(${t.title})) between 1 and 200`),
    check("opportunities_version_check", sql`${t.version} >= 1`),
    // perdida ⇔ lost_at and a 1–500 character reason; ganada ⇒ won_at (DC-13); closed ⇒ no next contact date.
    check(
      "opportunities_lost_check",
      sql`${t.stage} <> 'perdida' or (${t.lostAt} is not null and ${t.lostReason} is not null and char_length(btrim(${t.lostReason})) between 1 and 500)`,
    ),
    check("opportunities_not_lost_check", sql`${t.stage} = 'perdida' or (${t.lostAt} is null and ${t.lostReason} is null)`),
    check("opportunities_won_check", sql`${t.stage} <> 'ganada' or ${t.wonAt} is not null`),
    check("opportunities_closed_next_contact_check", sql`${t.stage} in (${OPEN_STAGE_LIST}) or ${t.nextContactAt} is null`),
    check(
      "opportunities_crisp_session_check",
      sql`(${t.source} = 'crisp') = (${t.crispSessionId} is not null) and (${t.crispSessionId} is null or char_length(${t.crispSessionId}) between 1 and 200)`,
    ),
    uniqueIndex("opportunities_crisp_session_id_key").on(t.crispSessionId),
    check(
      "opportunities_crisp_snapshot_check",
      sql`(${t.crispWebsiteId} is null or (${t.source} = 'crisp' and char_length(${t.crispWebsiteId}) between 1 and 200)) and (${t.crispInsights} is null or (${t.source} = 'crisp' and jsonb_typeof(${t.crispInsights}) = 'object' and pg_column_size(${t.crispInsights}) <= 16384))`,
    ),
    // Keyset pagination of the Kanban columns (sprint-003.md §3.2.1): updated_at DESC, id DESC.
    index("opportunities_stage_updated_idx").on(t.stage, t.updatedAt.desc().nullsFirst(), t.id.desc().nullsFirst()),
    index("opportunities_owner_stage_updated_idx").on(t.ownerUserId, t.stage, t.updatedAt.desc().nullsFirst(), t.id.desc().nullsFirst()),
    index("opportunities_contact_created_idx").on(t.contactId, t.createdAt),
    // Follow-up lists (sprint-004.md §5.4): partial on open stages; the second uses the same expression as the rule.
    index("opportunities_open_next_contact_idx")
      .on(t.nextContactAt, t.id)
      .where(sql`${t.stage} in (${OPEN_STAGE_LIST}) and ${t.nextContactAt} is not null`),
    index("opportunities_open_followup_ref_idx")
      .on(sql`(coalesce(${t.lastFollowupAt}, ${t.createdAt}))`, t.id)
      .where(sql`${t.stage} in (${OPEN_STAGE_LIST})`),
  ],
);

// Insert-only history (a trigger in migration 0002 rejects UPDATE and DELETE). metadata holds ids, stages and instants,
// never names, emails or phones; free text (follow-up, loss reason, reopening note) lives in body (D-004-2).
export const activities = pgTable(
  "activities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "restrict" }),
    kind: activityKind("kind").notNull(),
    type: activityType("type").notNull(),
    body: text("body"),
    metadata: jsonb("metadata").$type<Record<string, string | null>>().notNull().default({}),
    occurredAt: timestamp("occurred_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    createdBy: userRef("created_by"),
  },
  (t) => [
    check("activities_kind_type_check", sql`(${t.kind} = 'manual') = (${t.type}::text in (${MANUAL_TYPE_LIST}))`),
    check(
      "activities_body_check",
      sql`case
        when ${t.kind} = 'manual' or ${t.type}::text = 'reopened' then ${t.body} is not null and char_length(btrim(${t.body})) between 1 and 2000
        when ${t.type}::text = 'closed_lost' then ${t.body} is not null and char_length(btrim(${t.body})) between 1 and 500
        else ${t.body} is null
      end`,
    ),
    index("activities_opportunity_occurred_idx").on(t.opportunityId, t.occurredAt),
  ],
);

// Sprint 007 (modelo-datos §3, DC-12): one sale per external sale id; a confirmed sale carries amount and currency.
// occurred_at is the effective date from the source, null when it does not provide one (never the reception time).
// Sprint 014 (D-014-08/09/15): an admin resolves a pending_review sale once, as confirmed or rejected; reviewed_by and
// reviewed_at come from the server and review_note holds the evidence or the reason. rejected is terminal.
export const saleStatus = pgEnum("sale_status", ["pending_review", "confirmed", "rejected"]);

export const sales = pgTable(
  "sales",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contactId: uuid("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "restrict" }),
    externalSaleId: text("external_sale_id").notNull(),
    status: saleStatus("status").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }),
    currency: text("currency"),
    occurredAt: timestamp("occurred_at", { mode: "date", withTimezone: true }),
    receivedAt: timestamp("received_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    isAutocharge: boolean("is_autocharge"),
    category: text("category"),
    updatedAt: updatedAt(),
    reviewedBy: userRef("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { mode: "date", withTimezone: true }),
    reviewNote: text("review_note"),
  },
  (t) => [
    uniqueIndex("sales_external_sale_id_key").on(t.externalSaleId),
    index("sales_contact_occurred_idx").on(t.contactId, t.occurredAt),
    check("sales_external_sale_id_check", sql`char_length(${t.externalSaleId}) between 1 and 200`),
    check("sales_confirmed_check", sql`${t.status} <> 'confirmed' or (${t.amount} is not null and ${t.currency} is not null)`),
    check("sales_amount_check", sql`${t.amount} is null or ${t.amount} >= 0`),
    check("sales_currency_check", sql`${t.currency} is null or ${t.currency} ~ '^[A-Z]{3}$'`),
    check("sales_category_check", sql`${t.category} is null or char_length(${t.category}) between 1 and 100`),
    // status::text: 'rejected' is added in the same migration transaction (sprint-004.md §5.1.1).
    check("sales_review_check", sql`(${t.reviewedBy} is null) = (${t.reviewedAt} is null) and (${t.status}::text <> 'pending_review' or ${t.reviewedBy} is null)`),
    check("sales_rejected_check", sql`${t.status}::text <> 'rejected' or (${t.reviewedBy} is not null and ${t.reviewNote} is not null)`),
    check("sales_review_note_check", sql`${t.reviewNote} is null or char_length(btrim(${t.reviewNote})) between 1 and 1000`),
  ],
);

// One attribution per sale (PK) and one attributed purchase per opportunity (unique) in the MVP (DC-12). Sales without
// attribution have no row; ganada versus «perdida with purchase» is derived from the opportunity stage (DC-10).
export const attributions = pgTable("attributions", {
  saleId: uuid("sale_id")
    .primaryKey()
    .references(() => sales.id, { onDelete: "restrict" }),
  opportunityId: uuid("opportunity_id")
    .notNull()
    .unique("attributions_opportunity_id_key")
    .references(() => opportunities.id, { onDelete: "restrict" }),
  ruleVersion: text("rule_version").notNull().default("DC-12"),
  attributedAt: timestamp("attributed_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});

// Sprint 005 (modelo-datos §3 «Integración», ADR-003): one row per effective webhook event, unique per source and
// idempotency key, written in the same transaction as its business effects. A duplicate creates no row. The payload is
// minimized: ids, statuses and which contact fields arrived, never names, emails, phones or conversation messages.
export const integrationSource = pgEnum("integration_source", ["crisp", "signup", "purchase"]);
export const integrationEventStatus = pgEnum("integration_event_status", ["processed", "needs_review"]);

export const integrationEvents = pgTable(
  "integration_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    source: integrationSource("source").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    externalEventId: text("external_event_id"),
    schemaVersion: text("schema_version").notNull(),
    status: integrationEventStatus("status").notNull(),
    payloadMinimized: jsonb("payload_minimized").$type<Record<string, unknown>>().notNull(),
    payloadSha256: text("payload_sha256").notNull(),
    receivedAt: timestamp("received_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { mode: "date", withTimezone: true }),
    contactId: uuid("contact_id").references(() => contacts.id, { onDelete: "restrict" }),
    opportunityId: uuid("opportunity_id").references(() => opportunities.id, { onDelete: "restrict" }),
    saleId: uuid("sale_id").references(() => sales.id, { onDelete: "restrict" }),
    reviewReason: text("review_reason"),
  },
  (t) => [
    uniqueIndex("integration_events_source_key").on(t.source, t.idempotencyKey),
    index("integration_events_status_idx").on(t.status),
    index("integration_events_received_at_idx").on(t.receivedAt),
    check("integration_events_key_check", sql`char_length(${t.idempotencyKey}) between 1 and 300`),
    check("integration_events_sha256_check", sql`${t.payloadSha256} ~ '^[0-9a-f]{64}$'`),
    check("integration_events_review_check", sql`(${t.status} = 'needs_review') = (${t.reviewReason} is not null)`),
  ],
);

// Rejected or failed deliveries, written outside the business transaction; no payload, only a hash of the key.
export const integrationFailures = pgTable(
  "integration_failures",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    source: integrationSource("source").notNull(),
    idempotencyKeyHash: text("idempotency_key_hash"),
    httpStatus: integer("http_status").notNull(),
    errorCode: text("error_code").notNull(),
    at: timestamp("at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("integration_failures_at_idx").on(t.at),
    check("integration_failures_status_check", sql`${t.httpStatus} between 400 and 599`),
    check("integration_failures_code_check", sql`${t.errorCode} ~ '^[a-z_]{1,64}$'`),
  ],
);
