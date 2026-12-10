UPDATE "entries"
SET "featured" = true,
    "sort_order" = 5,
    "version" = "version" + 1,
    "updated_at" = now()
WHERE "kind" = 'project'
  AND "slug" = 'video-analyzer'
  AND (NOT "featured" OR "sort_order" <> 5);
