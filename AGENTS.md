# Agent guide

This repository is Aman Meenia's portfolio: a Next.js site with a private admin dashboard. Content lives in PostgreSQL and a private Cloudflare R2 bucket, not in files. This guide explains how the content works and how an agent (Codex, Claude Code, Antigravity, or any other) can add notes, diagrams, and Blog or Knowledge drafts.

## Rules for agents

- **Never publish.** Create and update drafts only. The admin reviews and publishes in the dashboard. Don't set `status: published` anywhere, including through SQL.
- **Never delete** notes, canvases, entries, or media, and don't run SQL that changes content. Use `npm run agent` for content.
- The CLI writes to the database and bucket in `.env.local`, which may be production. Confirm with the user before creating many items.
- Workspace notes are private. Don't copy their text, images, or `/admin/...` links into public pages yourself. Use `draft --from-note`, which only copies what the note shows and turns workspace links into plain text.
- Never print or commit `.env.local` values.

## How content is organized

| Where | What | Public? |
| --- | --- | --- |
| **Notes workspace** (`/admin/notes`) | Folders of notes, Excalidraw canvases, and files. Notes are block documents with callouts, toggles, columns, to-dos, Mermaid, images, canvases, and embeds of other notes. | Never |
| **Entries** (`/admin`, `/admin/blog`) | Blog articles (`article` → `/writing/<slug>`), Knowledge notes and paper notes (`note`, `paper` → `/knowledge/<slug>`), and projects, contributions, and education. Bodies are Markdown. | Only when `published` |
| **Article media** | Figures attached to one entry: a WebP image and, for drawings, the editable Excalidraw scene. Markdown references them as `![alt](/media/<id>)`. | With the entry |

The usual flow is to write and sketch in a note, then turn it into a Blog or Knowledge draft:

- In a note, **Publish → New blog article / knowledge note / paper note draft** creates a draft entry and opens it.
- In an entry, **Import from notes** fills the body from a note. **Update from note** imports the same note again after you edit it. Images and canvases are copied into Article media once and reused on later imports.

What a note becomes in the entry's Markdown:

| In the note | In the entry |
| --- | --- |
| Headings, lists, to-dos, quotes, code, bold, italic, strikethrough, links | The same Markdown |
| Mermaid block | A `mermaid` code fence, rendered as a diagram |
| Callout | A quote that starts with a bold title, such as **Tip** |
| Toggle | Its title in bold, followed by its content |
| Columns | Their blocks, one after another |
| Image, canvas | A figure in Article media. A canvas also keeps its editable scene. |
| Embedded note or block | Its content, inlined up to three levels deep |
| Embedded file | Left out, with a warning |
| Link to a workspace item | Plain text |

A canvas needs a preview to be published. Opening it once in the dashboard creates one.

## The content CLI

Run `npm run agent -- help` for every option. Add `--json` for machine-readable output.

```bash
npm run agent -- list                      # notes, canvases, entries, and folders, with ids
npm run agent -- list --kind article
npm run agent -- read <id>                 # a note as Markdown, a canvas's text, or an entry's body

npm run agent -- note notes/caching.md --tags "system design, caching"
npm run agent -- canvas diagrams/flow.excalidraw --title "Delivery flow"

npm run agent -- draft --from-note <note-id> --kind article     # a Blog draft from a note
npm run agent -- draft post.md --kind note                      # a Knowledge draft from Markdown
npm run agent -- draft post.md --update <entry-id>              # replace a draft's body
npm run agent -- draft --from-note <note-id> --update <entry-id>
```

Each command prints the dashboard URL to review the result.

### Writing a note file

`note` takes Markdown. Optional YAML frontmatter can set `title` and `tags`. A leading `# Title` is used as the title if there is no `title` property.

````markdown
---
title: How webhook retries work
tags: [webhooks, reliability]
---

Retries use exponential backoff with jitter.

> [!tip] Idempotency
> Receivers should dedupe on the event id.

- [x] Backoff
- [ ] Dead-letter queue

```mermaid
sequenceDiagram
  Sender->>Receiver: POST /hook
  Receiver-->>Sender: 500
  Sender->>Receiver: retry after 2s
```

![Retry timeline](./retry-timeline.png)

![[delivery-flow.excalidraw]]
````

- `> [!note]`, `> [!tip]`, `> [!warning]`, and `> [!info]` become callouts. The rest of the first line is the callout's title.
- Local images (PNG, JPEG, WebP, GIF, SVG, up to 10 MB) are uploaded. Paths are relative to the Markdown file.
- A local `.excalidraw` or `.excalidraw.md` file, embedded with `![[file]]` or `![](file)`, becomes a canvas inside the note.
- Notes have no table block. A table is kept as a `markdown` code block.
- Toggles and columns can only be added in the dashboard editor.

### Writing a draft file

`draft <file.md>` accepts the same frontmatter as the dashboard's **Import Markdown**: `title`, `summary`, `date` (`YYYY-MM-DD`), `category`, `tags`, `technologies`, and `takeaways` (a list). `category`, `technologies`, and `takeaways` apply to Blog articles only.

- The public site renders GitHub-flavored Markdown with Shiki code highlighting and `mermaid` fences. Raw HTML is ignored. `#` and `##` both render as section headings and feed the table of contents.
- Local images become figures. To keep a diagram editable, put `name.excalidraw` next to `name.png` and reference the PNG.
- A draft can't reference an `.excalidraw` file directly, because a figure needs an image and Excalidraw images are rendered in the browser. Export a PNG, or create a note with `note` and then run `draft --from-note`.
- Summary is required (up to 320 characters). Without one, the title is used.

## Diagrams: Mermaid or Excalidraw

- Use **Mermaid** for flows, sequences, state machines, and ER diagrams that can be generated from text. It works in notes and entries, and agents can write it directly.
- Use **Excalidraw** for hand-drawn architecture sketches and explanations that need free layout. Write an `.excalidraw` file and import it with `note` or `canvas`. The admin can refine it in the dashboard.

A minimal `.excalidraw` file is JSON with `type`, `version`, and `elements`. Each element needs `id`, `type`, `x`, `y`, `width`, and `height`. Text needs `text`, `fontSize`, and `fontFamily`. Bind text to a shape with the shape's `boundElements` and the text's `containerId`. Bind arrows with `startBinding` and `endBinding`. Excalidraw fills in other fields when the scene loads.

```json
{
  "type": "excalidraw",
  "version": 2,
  "elements": [
    { "id": "api", "type": "rectangle", "x": 0, "y": 0, "width": 180, "height": 80, "boundElements": [{ "type": "text", "id": "api-label" }] },
    { "id": "api-label", "type": "text", "x": 20, "y": 28, "width": 140, "height": 25, "text": "Webhook API", "fontSize": 20, "fontFamily": 5, "containerId": "api", "textAlign": "center", "verticalAlign": "middle" },
    { "id": "queue", "type": "rectangle", "x": 300, "y": 0, "width": 180, "height": 80 },
    { "id": "send", "type": "arrow", "x": 180, "y": 40, "width": 120, "height": 0, "points": [[0, 0], [120, 0]], "startBinding": { "elementId": "api", "focus": 0, "gap": 1 }, "endBinding": { "elementId": "queue", "focus": 0, "gap": 1 } }
  ],
  "appState": { "viewBackgroundColor": "#ffffff" },
  "files": {}
}
```

The dashboard also imports drawings directly. In a note, use **Import Excalidraw** in the toolbar or `/Import Excalidraw` in the block menu. In a canvas, use **Import drawing**. Both accept `.excalidraw` files, Obsidian drawing notes (`.excalidraw.md`, plain or compressed), and Excalidraw PNG or SVG exports that include the scene.

## Recipes

**Turn a note into a blog post.** Run `list` to find the note, then `read <note-id>` to review it. Run `draft --from-note <note-id> --kind article` and report the review URL and any warnings. To polish the text first, write an improved Markdown file and run `draft <file.md> --update <entry-id>`.

**Take notes for the user.** Write Markdown with Mermaid or Excalidraw diagrams, then run `note <file.md> --tags ...`. Put it in a folder with `--folder <folder-id>`. Run `list` to see folder ids.

**Update a draft after feedback.** Run `read <entry-id>`, edit the Markdown, then run `draft <file.md> --update <entry-id>`. The CLI refuses to change published or archived entries. Tell the user to edit those in the dashboard.

## Working on the code

Read [README.md](README.md) for setup and structure and [docs/r2-workspace-plan.md](docs/r2-workspace-plan.md) for how storage and the workspace work.

- Validation is in `src/validation`, persistence in `src/repositories`, server actions in `src/app/admin/actions`, and route handlers use `defineRoute` from `src/lib/http/route.ts`.
- The note format is in `src/lib/blocks/`: `document.ts` (schema and indexing), `to-markdown.ts` (publishing), and `from-markdown.ts` (CLI import). Publishing is in `src/lib/note-publish.ts`.
- Run `npm run typecheck` and `npm run lint` before you finish. Use `npm run r2:check` to test storage. After schema changes, run `npm run db:generate` and commit the migration.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
