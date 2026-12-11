ALTER TABLE "article_media" ADD COLUMN "source_key" text;--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "source_item_id" uuid;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_source_item_id_workspace_items_id_fk" FOREIGN KEY ("source_item_id") REFERENCES "public"."workspace_items"("id") ON DELETE set null ON UPDATE no action;