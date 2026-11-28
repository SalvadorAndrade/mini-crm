-- Sprint 004 (sprint-004.md §5.1): follow-up columns, closing as perdida, manual activity types and partial indexes.
-- Option A of §5.1.1: ADD VALUE inside the migrator's single transaction; no statement uses a new value as an enum
-- (the CHECK constraints compare type::text), so the values become usable once the transaction commits.
ALTER TYPE "public"."activity_type" ADD VALUE 'nota';--> statement-breakpoint
ALTER TYPE "public"."activity_type" ADD VALUE 'llamada';--> statement-breakpoint
ALTER TYPE "public"."activity_type" ADD VALUE 'correo';--> statement-breakpoint
ALTER TYPE "public"."activity_type" ADD VALUE 'mensaje';--> statement-breakpoint
ALTER TYPE "public"."activity_type" ADD VALUE 'reunion';--> statement-breakpoint
ALTER TYPE "public"."activity_type" ADD VALUE 'otra';--> statement-breakpoint
ALTER TYPE "public"."activity_type" ADD VALUE 'next_contact_changed';--> statement-breakpoint
ALTER TYPE "public"."activity_type" ADD VALUE 'closed_lost';--> statement-breakpoint
ALTER TYPE "public"."activity_type" ADD VALUE 'reopened';--> statement-breakpoint
ALTER TABLE "activities" DROP CONSTRAINT "activities_body_check";--> statement-breakpoint
ALTER TABLE "opportunities" ADD COLUMN "next_contact_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "opportunities" ADD COLUMN "last_followup_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "opportunities" ADD COLUMN "lost_reason" text;--> statement-breakpoint
ALTER TABLE "opportunities" ADD COLUMN "lost_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "opportunities" ADD COLUMN "won_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "opportunities_open_next_contact_idx" ON "opportunities" USING btree ("next_contact_at","id") WHERE "opportunities"."stage" in ('nueva', 'contactada', 'en_negociacion') and "opportunities"."next_contact_at" is not null;--> statement-breakpoint
CREATE INDEX "opportunities_open_followup_ref_idx" ON "opportunities" USING btree ((coalesce("last_followup_at", "created_at")),"id") WHERE "opportunities"."stage" in ('nueva', 'contactada', 'en_negociacion');--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_kind_type_check" CHECK (("activities"."kind" = 'manual') = ("activities"."type"::text in ('nota', 'llamada', 'correo', 'mensaje', 'reunion', 'otra')));--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_body_check" CHECK (case
        when "activities"."kind" = 'manual' or "activities"."type"::text = 'reopened' then "activities"."body" is not null and char_length(btrim("activities"."body")) between 1 and 2000
        when "activities"."type"::text = 'closed_lost' then "activities"."body" is not null and char_length(btrim("activities"."body")) between 1 and 500
        else "activities"."body" is null
      end);--> statement-breakpoint
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_lost_check" CHECK ("opportunities"."stage" <> 'perdida' or ("opportunities"."lost_at" is not null and "opportunities"."lost_reason" is not null and char_length(btrim("opportunities"."lost_reason")) between 1 and 500));--> statement-breakpoint
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_not_lost_check" CHECK ("opportunities"."stage" = 'perdida' or ("opportunities"."lost_at" is null and "opportunities"."lost_reason" is null));--> statement-breakpoint
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_won_check" CHECK ("opportunities"."stage" <> 'ganada' or "opportunities"."won_at" is not null);--> statement-breakpoint
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_closed_next_contact_check" CHECK ("opportunities"."stage" in ('nueva', 'contactada', 'en_negociacion') or "opportunities"."next_contact_at" is null);