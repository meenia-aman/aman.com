CREATE TYPE "public"."workspace_item_kind" AS ENUM('note', 'canvas', 'file');--> statement-breakpoint
CREATE TYPE "public"."workspace_ref_type" AS ENUM('embed_note', 'embed_block', 'embed_canvas', 'link');--> statement-breakpoint
CREATE TABLE "workspace_folders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"parent_id" uuid,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 100 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_folders_not_own_parent" CHECK ("workspace_folders"."parent_id" is distinct from "workspace_folders"."id")
);
--> statement-breakpoint
CREATE TABLE "workspace_item_refs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_item_id" uuid NOT NULL,
	"target_item_id" uuid NOT NULL,
	"target_block_id" text,
	"ref_type" "workspace_ref_type" NOT NULL,
	CONSTRAINT "workspace_item_refs_unique" UNIQUE NULLS NOT DISTINCT("source_item_id","target_item_id","target_block_id","ref_type")
);
--> statement-breakpoint
CREATE TABLE "workspace_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"folder_id" uuid,
	"kind" "workspace_item_kind" NOT NULL,
	"title" text NOT NULL,
	"content_key" text,
	"preview_key" text,
	"file_name" text,
	"mime_type" text,
	"byte_size" integer DEFAULT 0 NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"search_text" text DEFAULT '' NOT NULL,
	"pinned" boolean DEFAULT false NOT NULL,
	"published_entry_id" uuid,
	"sort_order" integer DEFAULT 100 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workspace_folders" ADD CONSTRAINT "workspace_folders_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."workspace_folders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_item_refs" ADD CONSTRAINT "workspace_item_refs_source_item_id_workspace_items_id_fk" FOREIGN KEY ("source_item_id") REFERENCES "public"."workspace_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_item_refs" ADD CONSTRAINT "workspace_item_refs_target_item_id_workspace_items_id_fk" FOREIGN KEY ("target_item_id") REFERENCES "public"."workspace_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_items" ADD CONSTRAINT "workspace_items_folder_id_workspace_folders_id_fk" FOREIGN KEY ("folder_id") REFERENCES "public"."workspace_folders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_items" ADD CONSTRAINT "workspace_items_published_entry_id_entries_id_fk" FOREIGN KEY ("published_entry_id") REFERENCES "public"."entries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_folders_sibling_name" ON "workspace_folders" USING btree (coalesce("parent_id", '00000000-0000-0000-0000-000000000000'::uuid),lower("name")) WHERE "workspace_folders"."archived_at" is null;--> statement-breakpoint
CREATE INDEX "workspace_item_refs_target" ON "workspace_item_refs" USING btree ("target_item_id");--> statement-breakpoint
CREATE INDEX "workspace_items_folder" ON "workspace_items" USING btree ("folder_id","sort_order");--> statement-breakpoint
CREATE INDEX "workspace_items_recent" ON "workspace_items" USING btree ("updated_at");--> statement-breakpoint
CREATE INDEX "workspace_items_search" ON "workspace_items" USING gin (to_tsvector('simple', "title" || ' ' || "search_text"));--> statement-breakpoint
CREATE INDEX "workspace_items_tags" ON "workspace_items" USING gin ("tags");