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

Bucket CORS policy:

```json
[{
  "AllowedOrigins": ["http://localhost:3000"],
  "AllowedMethods": ["GET", "PUT", "HEAD"],
  "AllowedHeaders": ["Content-Type", "Content-Length", "If-None-Match"],
  "ExposeHeaders": ["ETag"],
  "MaxAgeSeconds": 3600
}]
```

`npm run r2:cleanup` deletes due objects from `r2_cleanup_queue`. Requests also drain the queue after they respond, but abandoned uploads only become due after a day, so run this on a schedule (for example daily) in production.

## Key layout

| Key | Content | Phase |
| --- | --- | --- |
| `media/<entryId>/<mediaId>/image.webp` | Processed entry image or diagram raster | 1 |
| `media/<entryId>/<mediaId>/scene.excalidraw` | Editable Excalidraw source for an entry figure | 1 |
| `workspace/notes/<itemId>/<revisionId>.blocks.json` | Note block tree | 2 |
| `workspace/canvases/<itemId>/<revisionId>.excalidraw` | Standalone canvas scene | 2 |
| `workspace/canvases/<itemId>/<revisionId>.preview` | Canvas thumbnail (WebP or PNG) | 2 |
| `workspace/files/<itemId>/<revisionId>` | Uploaded file; the display name lives in Postgres | 2 |
| `workspace/assets/<sha256>` | Image pasted into a canvas or note, stored once and shared | 3 |

## Phase 1: entry media on R2 (done)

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

## Phase 2: workspace schema, repositories, and API (done)

Goal: a complete admin-only API for folders, notes, canvases, and files, with no UI yet.

Tables (migration `0009`):

- `workspace_folders`: nested through `parent_id`. Sibling names are unique, case-insensitive, among non-archived folders. Moves are checked for cycles under an advisory lock.
- `workspace_items`: `kind` is `note`, `canvas`, or `file`. Holds the title, R2 `content_key` and `preview_key`, size, MIME type, tags, `search_text`, `pinned`, and an optimistic `version`. Purging a folder deletes its items explicitly, never by cascade, so their R2 keys are always queued.
- `workspace_item_refs`: which item embeds or links which item or block, for backlinks.

Archiving moves a folder or item to the trash and hides everything under it. Restoring an item or folder whose parent is gone moves it to the root. Permanent deletion only works from the trash.

### Upload flow

1. `POST /api/admin/storage/presign` with `{ itemId, purpose, contentType, byteSize }`. The server checks the item kind and the per-purpose type and size limits, records the key as a pending upload, and returns a PUT URL signed for that exact size and type. R2 rejects anything else.
2. The browser PUTs the bytes straight to R2 with `If-None-Match: *`. The URL is create-only and expires after 2 minutes, so a replayed request cannot overwrite a saved revision.
3. `PATCH /api/admin/workspace/items/[id]` with `{ version, content: { key, searchText, refs } }` or `previewKey`. The server checks the key belongs to this item, confirms the object with `HeadObject`, claims the pending upload, and queues the replaced revision for deletion.

Uploads that are never committed are deleted after 24 hours. A commit claims all of its uploads or none of them, and never claims a key that a cleanup run has already tried to delete.

| Purpose | Item kind | Types | Limit |
| --- | --- | --- | --- |
| `note-content` | note | `application/json` | 5 MB |
| `canvas-scene` | canvas | Excalidraw JSON | 15 MB |
| `canvas-preview` | canvas | WebP, PNG | 5 MB |
| `file` | file | any | 25 MB |

### Routes

All routes require an admin session. Writes also require a same-origin request.

| Route | Does |
| --- | --- |
| `GET /api/admin/workspace/tree` | Live folders and items |
| `GET /api/admin/workspace/trash` | Top-level archived folders and items |
| `GET /api/admin/workspace/search?q=` | Prefix search over title, text, and tags; recent items when empty |
| `POST /api/admin/workspace/folders` | Create a folder |
| `PATCH /api/admin/workspace/folders/[id]` | Rename, move, reorder, archive, or restore |
| `DELETE /api/admin/workspace/folders/[id]` | Permanently delete an archived folder and its contents |
| `POST /api/admin/workspace/items` | Create a note, canvas, or file |
| `GET /api/admin/workspace/items/[id]` | Metadata plus 2-minute signed content and preview URLs |
| `PATCH /api/admin/workspace/items/[id]` | Edit metadata, move, archive, restore, or commit uploads |
| `DELETE /api/admin/workspace/items/[id]?version=` | Permanently delete an archived item |
| `GET /api/admin/workspace/items/[id]/backlinks` | Live items that reference this one |
| `POST /api/admin/storage/presign` | Sign a direct upload |

Files that browsers could execute are served from R2 with `Content-Disposition: attachment`. PDFs, common images, and plain text open inline. R2 keys never reach the browser.

This phase adds the R2 origin to `connect-src` in the `/admin/:path*` CSP only.

Not in this phase: the server still trusts the client for a note's `searchText` and `refs`. Phase 4 derives them from the block document.

## Phase 3: workspace shell and standalone Excalidraw (done)

Goal: use the workspace from the admin, with full-page Excalidraw canvases and file uploads.

- `Notes` tab in the admin nav. `/admin/notes` lists pinned and recent items, `/admin/notes/trash` restores or permanently deletes, and `/admin/notes/[id]` opens an item.
- The sidebar shows nested folders and items. Each row's ⋯ menu creates notes, canvases, folders, and uploads, and renames, moves, pins, or trashes. Open folders are remembered in `localStorage`. `⌘P` / `Ctrl+P` opens a quick switcher over workspace search.
- The item header has a breadcrumb, an editable title, tags, and a pin button.
- **Canvases** reuse the entry drawing editor. `useDrawingCanvas` now takes a `loadScene()` function instead of a media id. Canvases autosave 3 seconds after the last change and on `⌘S`. Each save uploads the scene, a WebP preview, and any new pasted images, then commits them. Text labels become the item's search text.
- **Pasted images** are stored once at `workspace/assets/<sha256>` and the scene keeps only the hash. On the first commit of a new image, the server downloads it and checks the hash. The scene is no longer limited by base64 images.
- **Files** upload straight to R2. Images preview inline; PDFs and other files open or download through `/api/admin/workspace/items/[id]/content`, which redirects to a fresh signed URL.
- **Notes** can be created, renamed, tagged, moved, and trashed. Their editor is Phase 4.

Known limitation: canvas images are shared by hash, so they are not deleted when a canvas is purged. A later cleanup job can delete hashes that no saved scene references.

## Phase 4: block editor (done)

Notes use TipTap 3 (MIT), which installs cleanly on React 19.

**Stored format.** A note is stored in R2 as `{ schemaVersion: 1, doc }`, where `doc` is the editor's ProseMirror JSON. This replaces the custom `BlockNode` tree in the original plan. Converting to and from a second format would add a lossy layer, and ProseMirror JSON already nests blocks inside blocks. Every block has a stable `attrs.id`, assigned by the UniqueID extension, so other notes can embed a single block. The shared helpers are in `src/lib/blocks/document.ts`.

**Blocks.**

| Kind | Blocks |
| --- | --- |
| Text | Paragraphs, headings 1–3, quotes, code blocks, dividers |
| Lists | Bulleted, numbered, and to-do lists, nested with Tab |
| Containers that hold any blocks | Toggles, callouts (note, tip, warning, info), two or three columns |
| Media | Mermaid diagrams with a live preview, images |
| Workspace items | Excalidraw canvases, embeds of a note, block, canvas, or file |

**Editing.**

- Markdown shortcuts work as you type: `#`, `-`, `1.`, `[]`, `>`, and code fences. Typing `/` opens a filterable block menu, and selecting text opens a formatting toolbar.
- Images can be pasted, dropped, or chosen. They are stored once by SHA-256 in `workspace/assets/` and served through `/api/admin/workspace/assets/<sha256>`, which redirects to a signed URL.
- `/excalidraw` creates a canvas next to the note and opens it in a dialog. The dialog saves before it closes, and the note shows the canvas preview.
- Embeds are read-only and update when the source changes. An embed inside an embedded note shows as a link, so notes that embed each other stay finite.
- Links to `#block-<id>` scroll to and highlight that block.
- The toolbar imports Markdown files and copies the note as Markdown. Callouts export in Obsidian `> [!note]` syntax, toggles as `<details>`, and Mermaid as a fenced block.
- Autosave runs 2.5 seconds after the last change, on `⌘S`, and when you leave the page.
- Saves to one item run one at a time in each tab, so a rename and an autosave never conflict with each other.

**Server-side indexing.** When a note is committed, the server reads it back from R2, validates the structure (at most 64 levels deep and 200,000 nodes), and derives the search text, backlinks, and image list itself. It ignores any `searchText` or `refs` the client sends for notes. Item pages list backlinks under "Referenced in".

## Phase 5: publish bridge (done)

A note becomes a Blog or Knowledge entry in two ways, and neither publishes anything:

- **From a note:** **Publish → New … draft** saves the note, then `POST /api/admin/workspace/items/[id]/publish` with `{ kind }` creates a draft entry, fills it, and opens it.
- **From an entry:** **Import from notes** calls `POST /api/admin/entries/[id]/import-note` with `{ itemId }`. The response holds the Markdown and the entry's media. The editor puts the Markdown in the body for the admin to review and save. **Update from note** imports the entry's linked note again.

How it works (`src/lib/note-publish.ts`, `src/lib/blocks/to-markdown.ts`):

1. The server reads the note and any embedded notes (up to three levels and 50 notes) from R2.
2. Images and canvas previews are converted to WebP and copied into `article_media`. Each copy records `source_key` (`asset:<sha256>` or `canvas:<previewKey>`), so importing again reuses it. A canvas also keeps its editable scene when it fits in 2 MB with its images inlined.
3. The note compiles to Markdown the public renderer supports. Embedded notes are inlined. Embedded files are left out, and links into `/admin` become plain text, so private content and URLs never reach the entry. Anything left out is returned as a warning.
4. `entries.source_item_id` records the note an entry was imported from. Public queries never return it.

Migration `0011` adds `entries.source_item_id` and `article_media.source_key`.

Canvases also save once as soon as they open if they have content but no preview, so canvases created outside the browser get a preview the first time they are opened.

## Storage relay

Some browsers can't reach R2 directly: a network or DNS that blocks `*.r2.cloudflarestorage.com`, an extension, or an origin the bucket's CORS policy doesn't list (such as `127.0.0.1:3000` or a LAN address). The first direct read or upload that fails without a response switches that tab to the relay for the rest of the session:

- `PUT /api/admin/storage/relay` with `X-Object-Key` uploads a presigned object through the app. It accepts only pending keys, applies the purpose's type and size limits, checks image hashes, and never overwrites.
- `?relay` on `/api/admin/workspace/items/[id]/content`, `/preview`, and `/api/admin/workspace/assets/[sha256]` streams the object instead of redirecting.

Commits verify relayed uploads the same way as direct ones.

## Agent CLI

`npm run agent` lets AI agents and the terminal create notes from Markdown, canvases from `.excalidraw` files, and draft entries from Markdown or notes. It uses the same repositories, pending-upload claims, and image hash checks as the dashboard. It only updates drafts and never publishes or deletes. See [AGENTS.md](../AGENTS.md).

Still deferred: deleting shared images that no saved canvas or note references.

## Verification for every phase

- `npm run typecheck` and `npm run lint`.
- Migrations apply cleanly; backfill row counts and `HeadObject` sizes match.
- Unauthenticated requests to admin pages, admin APIs, the presign endpoint, and `/media/<draft-id>` return a redirect, 403, or 404. Workspace items never appear in `/api/search`, `/sitemap.xml`, or `/feed.xml`.
- An unsigned request to any object key is refused.
