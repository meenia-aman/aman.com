CREATE TABLE "work_experience" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"employer" text NOT NULL,
	"role" text NOT NULL,
	"location" text DEFAULT '' NOT NULL,
	"period" text DEFAULT '' NOT NULL,
	"summary" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"technologies" text[] DEFAULT '{}'::text[] NOT NULL,
	"links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "content_status" DEFAULT 'draft' NOT NULL,
	"sort_order" integer DEFAULT 100 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "work_experience_slug_unique" UNIQUE("slug"),
	CONSTRAINT "work_experience_slug_format" CHECK ("work_experience"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "article_category" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "technologies" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "takeaways" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "cover_media_id" uuid;
--> statement-breakpoint
INSERT INTO "work_experience" ("id", "slug", "employer", "role", "period", "summary", "body", "technologies", "links", "status", "sort_order", "version", "updated_at")
SELECT "id", "slug", "title", "label", "period", "summary", "body", "tags", "links", "status", "sort_order", "version", "updated_at"
FROM "entries"
WHERE "kind" = 'experience'
ON CONFLICT ("slug") DO NOTHING;
