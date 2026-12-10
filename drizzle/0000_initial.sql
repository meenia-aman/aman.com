CREATE TYPE "public"."content_kind" AS ENUM('project', 'article', 'note', 'paper', 'contribution', 'experience', 'education');--> statement-breakpoint
CREATE TYPE "public"."content_status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
CREATE TYPE "public"."content_visual" AS ENUM('none', 'webhook', 'code', 'messages', 'terminal', 'layers');--> statement-breakpoint
CREATE TABLE "entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "content_kind" NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"status" "content_status" DEFAULT 'draft' NOT NULL,
	"visual" "content_visual" DEFAULT 'none' NOT NULL,
	"label" text DEFAULT '' NOT NULL,
	"period" text DEFAULT '' NOT NULL,
	"content_date" date,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 100 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entries_kind_slug_unique" UNIQUE("kind","slug"),
	CONSTRAINT "entries_slug_format" CHECK ("entries"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE TABLE "site_profile" (
	"id" text PRIMARY KEY NOT NULL,
	"data" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "entries_shared_section_slug_unique" ON "entries" USING btree ((case
    when "kind" in ('note', 'paper') then 'knowledge'
    when "kind" in ('experience', 'education') then 'about'
    else null end),"slug");--> statement-breakpoint
CREATE INDEX "entries_public_order" ON "entries" USING btree ("status","kind","sort_order","content_date");
