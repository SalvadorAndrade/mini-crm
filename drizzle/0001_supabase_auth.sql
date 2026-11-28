DROP TABLE "accounts";--> statement-breakpoint
DROP TABLE "sessions";--> statement-breakpoint
ALTER TABLE "users" RENAME COLUMN "google_sub" TO "auth_user_id";--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "auth_user_id" SET DATA TYPE uuid USING "auth_user_id"::uuid;--> statement-breakpoint
ALTER TABLE "users" RENAME CONSTRAINT "users_google_sub_unique" TO "users_auth_user_id_unique";