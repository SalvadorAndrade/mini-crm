CREATE TYPE "public"."integration_event_status" AS ENUM('processed', 'needs_review');--> statement-breakpoint
CREATE TYPE "public"."integration_source" AS ENUM('crisp', 'signup', 'purchase');--> statement-breakpoint
CREATE TABLE "integration_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" "integration_source" NOT NULL,
	"idempotency_key" text NOT NULL,
	"external_event_id" text,
	"schema_version" text NOT NULL,
	"status" "integration_event_status" NOT NULL,
	"payload_minimized" jsonb NOT NULL,
	"payload_sha256" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	"contact_id" uuid,
	"opportunity_id" uuid,
	"review_reason" text,
	CONSTRAINT "integration_events_key_check" CHECK (char_length("integration_events"."idempotency_key") between 1 and 300),
	CONSTRAINT "integration_events_sha256_check" CHECK ("integration_events"."payload_sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "integration_events_review_check" CHECK (("integration_events"."status" = 'needs_review') = ("integration_events"."review_reason" is not null))
);
--> statement-breakpoint
CREATE TABLE "integration_failures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" "integration_source" NOT NULL,
	"idempotency_key_hash" text,
	"http_status" integer NOT NULL,
	"error_code" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "integration_failures_status_check" CHECK ("integration_failures"."http_status" between 400 and 599),
	CONSTRAINT "integration_failures_code_check" CHECK ("integration_failures"."error_code" ~ '^[a-z_]{1,64}$')
);
--> statement-breakpoint
ALTER TABLE "opportunities" ADD COLUMN "crisp_session_id" text;--> statement-breakpoint
ALTER TABLE "integration_events" ADD CONSTRAINT "integration_events_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "integration_events" ADD CONSTRAINT "integration_events_opportunity_id_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."opportunities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "integration_events_source_key" ON "integration_events" USING btree ("source","idempotency_key");--> statement-breakpoint
CREATE INDEX "integration_events_status_idx" ON "integration_events" USING btree ("status");--> statement-breakpoint
CREATE INDEX "integration_events_received_at_idx" ON "integration_events" USING btree ("received_at");--> statement-breakpoint
CREATE INDEX "integration_failures_at_idx" ON "integration_failures" USING btree ("at");--> statement-breakpoint
CREATE UNIQUE INDEX "opportunities_crisp_session_id_key" ON "opportunities" USING btree ("crisp_session_id");--> statement-breakpoint
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_crisp_session_check" CHECK (("opportunities"."source" = 'crisp') = ("opportunities"."crisp_session_id" is not null) and ("opportunities"."crisp_session_id" is null or char_length("opportunities"."crisp_session_id") between 1 and 200));