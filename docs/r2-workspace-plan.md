# Cloudflare R2 storage and admin notes workspace

This plan moves images, Excalidraw scenes, and note bodies out of PostgreSQL into a private Cloudflare R2 bucket, then builds an admin-only notes workspace with folders, standalone Excalidraw canvases, and nested blocks.

Each phase ships on its own and is reviewed before the next one starts.

## Principles

- **Private by default.** The bucket has no public `r2.dev` URL and no custom domain. Objects are reachable only through short-lived signed URLs that the app issues after a visibility check. Workspace items are never public; only an explicit publish action copies content into `entries`.
- **Postgres is the index, R2 holds the bytes.** Folder trees, titles, tags, search text, versions, and R2 keys live in Postgres. Renames and moves never touch R2.
- **Opaque, immutable keys.** Keys are built from UUIDs, never from titles or folder names. A changed object gets a new key, so cached URLs never serve stale content.
- **No orphans.** A database change that removes or replaces an object enqueues its key in `r2_cleanup_queue` inside the same transaction. A drain step deletes the objects after commit and retries failures.
- **Stay inside the free tier.** 10 GB storage, 1M writes and 10M reads per month. No `ListObjects` calls, debounced autosave, content-addressed Excalidraw images.

## Environment

```env
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=        # API token: Object Read & Write, scoped to one bucket
R2_SECRET_ACCESS_KEY=
R2_BUCKET_NAME=
R2_ENDPOINT=             # optional, defaults to https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com
```

`npm run r2:check` verifies credentials, signed URLs, that unsigned reads are refused, and the CORS policy for `SITE_URL`.

## Key layout

| Key | Content | Phase |
| --- | --- | --- |
| `media/<entryId>/<mediaId>/image.webp` | Processed entry image or diagram raster | 1 |
| `media/<entryId>/<mediaId>/scene.excalidraw` | Editable Excalidraw source for an entry figure | 1 |
| `workspace/notes/<itemId>/<revisionId>.blocks.json` | Note block tree | 4 |
| `workspace/canvases/<itemId>/<revisionId>.excalidraw` | Standalone canvas scene | 3 |
| `workspace/canvases/<itemId>/<revisionId>.webp` | Canvas thumbnail | 3 |
| `workspace/files/<itemId>/<fileId>` | Uploaded file; the display name lives in Postgres | 3 |
| `workspace/excalidraw-assets/<sha256>` | Deduplicated image pasted into a canvas | 3 |

## Phase 1: entry media on R2 (this change)

Goal: new uploads stop writing image and scene bytes to Postgres, existing rows move to R2, and nothing visible changes for readers.

1. `src/lib/storage/r2.ts`: server-only S3 client with put, copy, head, get, delete, and signed GET and PUT URLs.
2. Migration `0008`: on `article_media`, add `image_key`, `scene_key`, `image_bytes`, `scene_bytes`, make `image` nullable, and require either `image` or `image_key`. Add `r2_cleanup_queue`.
3. Uploads write the WebP and scene to R2 and store only keys and sizes. If the transaction fails, the uploaded objects are deleted.
4. Reads work for both kinds of row:
   - `GET /media/[id]` keeps its visibility check. For an R2 row it redirects (302) to a signed GET URL: 2 minutes and `no-store` for drafts and admin previews, about 1 hour and `private, max-age=300` for published figures. Legacy rows still stream from `bytea`.
   - `GET /api/admin/media/[id]` streams the scene through the server, so the admin CSP stays `connect-src 'self'`.
5. Deleting an attachment or an entry enqueues its R2 keys in the same transaction and drains the queue after the response.
6. `npm run media:backfill` copies legacy `bytea` and scene text to R2, verifies sizes with `HeadObject`, and sets the keys. It is idempotent and leaves the legacy columns in place.

**Phase 1b (needs approval, destructive):** after the backfill is verified in every environment and the deployed app runs the Phase 1 code, drop `article_media.image` and `article_media.scene`, make `image_key` required, and run `VACUUM FULL article_media`.

## Phase 2: workspace schema, repositories, and API

Tables:

- `workspace_folders`: `id`, `parent_id` (self FK, cascade), `name`, `sort_order`, `archived_at`, timestamps. Sibling names are unique, case-insensitive, among non-archived folders. Moves run a recursive CTE check that rejects cycles.
- `workspace_items`: `id`, `folder_id`, `kind` (`note | canvas | file`), `title`, `content_key`, `preview_key`, `mime_type`, `byte_size`, `tags`, `search_text`, `pinned`, `published_entry_id` (FK to `entries`, set null), `sort_order`, `version`, `archived_at`, timestamps. GIN index on title, search text, and tags.
- `workspace_item_refs`: `source_item_id`, `target_item_id`, `target_block_id`, `ref_type` (`embed_note | embed_block | embed_canvas | link`) for backlinks.

API under `/api/admin/workspace/*`, all behind `authorizeAdminRead` and `authorizeAdminWrite`: tree, folder create, rename, move, and archive; item create, read (returns a signed GET URL), save with optimistic `version`, archive, restore, and purge; search; backlinks. `POST /api/admin/storage/presign` signs direct uploads with per-purpose size limits (block JSON 5 MB, scenes 15 MB, files 25 MB). Commit endpoints call `HeadObject` before writing Postgres.

This phase adds the R2 origin to `connect-src` in the `/admin/:path*` CSP, because the browser starts uploading directly to R2.

## Phase 3: workspace shell and standalone Excalidraw

- `Notes` tab in `admin-content-nav.tsx`, `/admin/notes` and `/admin/notes/[id]` with a folder sidebar, breadcrumbs, save status, and a `Cmd+P` switcher.
- Generalize `useDrawingCanvas` to take `loadScene()` instead of a hard-coded media URL, so entry figures, standalone canvases, and inline note diagrams share one editor.
- Move pasted canvas images out of the scene JSON into `workspace/excalidraw-assets/<sha256>`, and raise the scene size and element limits.
- Upload and preview for images and PDFs.

## Phase 4: block editor and publish bridge

- `src/lib/blocks/`: the `NoteDocument` schema (nested `BlockNode` tree with stable ids), Markdown import, and Markdown and plain-text export.
- Before Phase 4 starts, choose between TipTap with custom node views and a custom recursive React editor, based on a React 19 install test.
- Embedding blocks from other notes, backlinks, and an explicit "Publish to Knowledge / Blog" action that compiles the note to Markdown, promotes referenced media to `article_media`, and never exposes unpublished items.

## Verification for every phase

- `npm run typecheck` and `npm run lint`.
- Migrations apply cleanly; backfill row counts and `HeadObject` sizes match.
- Unauthenticated requests to admin pages, admin APIs, the presign endpoint, and `/media/<draft-id>` return a redirect, 403, or 404. Workspace items never appear in `/api/search`, `/sitemap.xml`, or `/feed.xml`.
- An unsigned request to any object key is refused.
