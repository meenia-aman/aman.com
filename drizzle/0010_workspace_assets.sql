CREATE TABLE "workspace_assets" (
	"sha256" text PRIMARY KEY NOT NULL,
	"byte_size" integer NOT NULL,
	"mime_type" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_assets_sha256_format" CHECK ("workspace_assets"."sha256" ~ '^[0-9a-f]{64}$')
);
