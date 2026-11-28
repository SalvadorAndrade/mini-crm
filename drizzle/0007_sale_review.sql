ALTER TYPE "public"."sale_status" ADD VALUE 'rejected';--> statement-breakpoint
ALTER TABLE "sales" ADD COLUMN "reviewed_by" text;--> statement-breakpoint
ALTER TABLE "sales" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sales" ADD COLUMN "review_note" text;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_review_check" CHECK (("sales"."reviewed_by" is null) = ("sales"."reviewed_at" is null) and ("sales"."status"::text <> 'pending_review' or "sales"."reviewed_by" is null));--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_rejected_check" CHECK ("sales"."status"::text <> 'rejected' or ("sales"."reviewed_by" is not null and "sales"."review_note" is not null));--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_review_note_check" CHECK ("sales"."review_note" is null or char_length(btrim("sales"."review_note")) between 1 and 1000);