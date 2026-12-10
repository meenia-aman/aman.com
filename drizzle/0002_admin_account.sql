CREATE TABLE "admin_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"singleton" boolean DEFAULT true NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"session_version" integer DEFAULT 1 NOT NULL,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	"last_failed_at" timestamp with time zone,
	CONSTRAINT "admin_accounts_singleton_unique" UNIQUE("singleton"),
	CONSTRAINT "admin_accounts_singleton_true" CHECK ("admin_accounts"."singleton"),
	CONSTRAINT "admin_accounts_email_lowercase" CHECK ("admin_accounts"."email" = lower("admin_accounts"."email"))
);
