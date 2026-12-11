CREATE TABLE "r2_cleanup_queue" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"object_key" text NOT NULL,
	"delete_after" timestamp with time zone DEFAULT now() NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "r2_cleanup_queue_object_key_unique" UNIQUE("object_key")
);
--> statement-breakpoint
ALTER TABLE "article_media" ALTER COLUMN "image" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "article_media" ADD COLUMN "image_key" text;--> statement-breakpoint
ALTER TABLE "article_media" ADD COLUMN "image_bytes" integer;--> statement-breakpoint
ALTER TABLE "article_media" ADD COLUMN "scene_key" text;--> statement-breakpoint
ALTER TABLE "article_media" ADD COLUMN "scene_bytes" integer;--> statement-breakpoint
CREATE INDEX "r2_cleanup_queue_due" ON "r2_cleanup_queue" USING btree ("delete_after");--> statement-breakpoint
ALTER TABLE "article_media" ADD CONSTRAINT "article_media_image_stored" CHECK ("article_media"."image" IS NOT NULL OR "article_media"."image_key" IS NOT NULL);