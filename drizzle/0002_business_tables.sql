CREATE TYPE "public"."activity_kind" AS ENUM('manual', 'system');--> statement-breakpoint
CREATE TYPE "public"."activity_type" AS ENUM('created', 'stage_changed', 'owner_changed');--> statement-breakpoint
CREATE TYPE "public"."contact_identifier_type" AS ENUM('email', 'phone');--> statement-breakpoint
CREATE TYPE "public"."opportunity_source" AS ENUM('manual', 'crisp');--> statement-breakpoint
CREATE TYPE "public"."opportunity_stage" AS ENUM('nueva', 'contactada', 'en_negociacion', 'ganada', 'perdida');--> statement-breakpoint
CREATE TABLE "activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"opportunity_id" uuid NOT NULL,
	"kind" "activity_kind" NOT NULL,
	"type" "activity_type" NOT NULL,
	"body" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	CONSTRAINT "activities_body_check" CHECK ("activities"."kind" = 'manual' or "activities"."body" is null)
);
--> statement-breakpoint
CREATE TABLE "contact_identifiers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contact_id" uuid NOT NULL,
	"type" "contact_identifier_type" NOT NULL,
	"value_normalized" text NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contact_identifiers_email_check" CHECK ("contact_identifiers"."type" <> 'email' or ("contact_identifiers"."value_normalized" = lower(btrim("contact_identifiers"."value_normalized")) and char_length("contact_identifiers"."value_normalized") <= 254 and "contact_identifiers"."value_normalized" ~ '^[^[:space:]@]+@[^[:space:]@]+$')),
	CONSTRAINT "contact_identifiers_phone_check" CHECK ("contact_identifiers"."type" <> 'phone' or "contact_identifiers"."value_normalized" ~ '^\+[1-9][0-9]{7,14}$')
);
--> statement-breakpoint
CREATE TABLE "contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"display_name" text NOT NULL,
	"company" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contacts_display_name_check" CHECK (char_length(btrim("contacts"."display_name")) between 1 and 200),
	CONSTRAINT "contacts_company_check" CHECK ("contacts"."company" is null or char_length("contacts"."company") <= 200),
	CONSTRAINT "contacts_version_check" CHECK ("contacts"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "opportunities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contact_id" uuid NOT NULL,
	"title" text NOT NULL,
	"stage" "opportunity_stage" DEFAULT 'nueva' NOT NULL,
	"owner_user_id" text,
	"source" "opportunity_source" DEFAULT 'manual' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "opportunities_title_check" CHECK (char_length(btrim("opportunities"."title")) between 1 and 200),
	CONSTRAINT "opportunities_version_check" CHECK ("opportunities"."version" >= 1)
);
--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_opportunity_id_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."opportunities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_identifiers" ADD CONSTRAINT "contact_identifiers_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activities_opportunity_occurred_idx" ON "activities" USING btree ("opportunity_id","occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "contact_identifiers_type_value_key" ON "contact_identifiers" USING btree ("type","value_normalized");--> statement-breakpoint
CREATE UNIQUE INDEX "contact_identifiers_primary_key" ON "contact_identifiers" USING btree ("contact_id","type") WHERE "contact_identifiers"."is_primary";--> statement-breakpoint
CREATE INDEX "contact_identifiers_contact_id_idx" ON "contact_identifiers" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "contacts_created_at_idx" ON "contacts" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "opportunities_stage_updated_idx" ON "opportunities" USING btree ("stage","updated_at" DESC NULLS FIRST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "opportunities_owner_stage_updated_idx" ON "opportunities" USING btree ("owner_user_id","stage","updated_at" DESC NULLS FIRST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "opportunities_contact_created_idx" ON "opportunities" USING btree ("contact_id","created_at");--> statement-breakpoint
-- D-003-7 (hand-written, portable): activities are insert-only for every role, including the table owner.
CREATE FUNCTION "public"."activities_reject_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'activities are immutable' USING ERRCODE = 'restrict_violation';
END;
$$;--> statement-breakpoint
CREATE TRIGGER "activities_immutable" BEFORE UPDATE OR DELETE ON "activities" FOR EACH ROW EXECUTE FUNCTION "public"."activities_reject_change"();--> statement-breakpoint
CREATE TRIGGER "activities_no_truncate" BEFORE TRUNCATE ON "activities" FOR EACH STATEMENT EXECUTE FUNCTION "public"."activities_reject_change"();
