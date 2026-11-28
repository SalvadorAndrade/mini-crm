CREATE TYPE "public"."sale_status" AS ENUM('pending_review', 'confirmed');--> statement-breakpoint
ALTER TYPE "public"."activity_type" ADD VALUE 'signed_up';--> statement-breakpoint
ALTER TYPE "public"."activity_type" ADD VALUE 'purchase_attributed';--> statement-breakpoint
CREATE TABLE "attributions" (
	"sale_id" uuid PRIMARY KEY NOT NULL,
	"opportunity_id" uuid NOT NULL,
	"rule_version" text DEFAULT 'DC-12' NOT NULL,
	"attributed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attributions_opportunity_id_key" UNIQUE("opportunity_id")
);
--> statement-breakpoint
CREATE TABLE "sales" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contact_id" uuid NOT NULL,
	"external_sale_id" text NOT NULL,
	"status" "sale_status" NOT NULL,
	"amount" numeric(14, 2),
	"currency" text,
	"occurred_at" timestamp with time zone,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"is_autocharge" boolean,
	"category" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sales_external_sale_id_check" CHECK (char_length("sales"."external_sale_id") between 1 and 200),
	CONSTRAINT "sales_confirmed_check" CHECK ("sales"."status" <> 'confirmed' or ("sales"."amount" is not null and "sales"."currency" is not null)),
	CONSTRAINT "sales_amount_check" CHECK ("sales"."amount" is null or "sales"."amount" >= 0),
	CONSTRAINT "sales_currency_check" CHECK ("sales"."currency" is null or "sales"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "sales_category_check" CHECK ("sales"."category" is null or char_length("sales"."category") between 1 and 100)
);
--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "external_account_id" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "signed_up_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "integration_events" ADD COLUMN "sale_id" uuid;--> statement-breakpoint
ALTER TABLE "attributions" ADD CONSTRAINT "attributions_sale_id_sales_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sales"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attributions" ADD CONSTRAINT "attributions_opportunity_id_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."opportunities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sales_external_sale_id_key" ON "sales" USING btree ("external_sale_id");--> statement-breakpoint
CREATE INDEX "sales_contact_occurred_idx" ON "sales" USING btree ("contact_id","occurred_at");--> statement-breakpoint
ALTER TABLE "integration_events" ADD CONSTRAINT "integration_events_sale_id_sales_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sales"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "contacts_external_account_id_key" ON "contacts" USING btree ("external_account_id");--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_external_account_id_check" CHECK ("contacts"."external_account_id" is null or char_length("contacts"."external_account_id") between 1 and 100);