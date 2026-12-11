# Aman Meenia

A developer portfolio, open-source showcase, technical writing archive, and public knowledge base. The private dashboard manages projects, articles, notes, paper reading notes, contributions, experience, education, and profile information.

## Run locally

Use Node.js 22.12 or newer.

```bash
npm ci
npm run dev
```

Visit [localhost:3000](http://localhost:3000). Without a database, the public site uses a read-only copy of the initial content. Configure PostgreSQL and an admin account to enable editing.

## Enable the dashboard

1. Copy `.env.example` to `.env.local` and set `DATABASE_URL` to a PostgreSQL connection string.
2. Generate a session secret with `openssl rand -base64 32` and set `AUTH_SECRET`. Set `AUTH_URL` and `SITE_URL` to the same public origin for the environment. For local development, use `http://localhost:3000`.
3. Initialize the database, create the single admin account, and visit [localhost:3000/admin](http://localhost:3000/admin).

```bash
npm run db:migrate
npm run db:seed
npm run db:create-admin -- "Aman Meenia" "amanmeenia09876@gmail.com"
npm run dev
```

The account command prompts for the initial password without displaying it. An existing matching account keeps its password when the command runs again. After signing in, open **Change password** on the dashboard and use a new password of at least 15 characters. Changing it signs out existing sessions.

The content seed runs once per database and imports the profile, legacy content, and the webhook project in a single transaction. Subsequent edits live in PostgreSQL. Run `npm run db:generate` after schema changes and commit the generated migration files.

### Manage content

- Open **New entry** to create something or select an existing entry to edit it.
- Choose **Draft**, **Published**, or **Archived**. Published content is visible immediately. Drafts and archived entries stay out of public pages, search, RSS, and the sitemap.
- Lower display order numbers appear first. Mark projects as featured to include them on the homepage. Webhook Platform starts at order 0.
- Enter external links one per line in `Label | URL` format. For a paper reading note, use a link to the original paper and put the commentary in the Markdown body.
- Use fenced code blocks for Shiki highlighting and a `mermaid` fence for diagrams. Raw HTML in Markdown is ignored. The editor shows a live preview, and the published reader adds syntax highlighting and article navigation.

### Blog and Work

- Open **Blog** in the dashboard to create or edit articles. Fill in the category, technologies, and **What I learned** for the article’s takeaways. The public Blog can filter by category, technology, or topic.
- Set an article’s cover by adding an image or drawing in **Article media**, then selecting it in **Cover image**. Existing articles use the site’s default illustration. The public reader includes a table of contents for longer posts and respects reduced-motion preferences.
- Use the **Work** dashboard to add or edit employer, role, dates, location, technologies, responsibilities, and publication status. Edit education entries from **Content**. Older About links redirect to Work or the corresponding detail page.

### Import from Obsidian

1. In a blog draft, paste Markdown or use **Import Markdown** with a `.md` file. The importer can fill empty fields from YAML properties such as `title`, `summary`, `date`, `category`, `tags`, `technologies`, and `takeaways`.
2. Save the draft. Paste an Excalidraw scene or Obsidian drawing note into the Markdown editor to open the drawing tool, or use **Draw diagram**, then **Import drawing** or **Paste drawing**. Editable `.excalidraw` and Obsidian drawing Markdown with plain or compressed scene data work here.
3. For a vault embed like `![[Delivery Flow.excalidraw.md]]`, select it under **Replace an Obsidian attachment** before adding or inserting the figure. Upload vault-local assets separately. For note links, use public Markdown URLs when the destination should be clickable on the site.

### Write in Notes, then publish

Notes (`/admin/notes`) is a private workspace for notes and Excalidraw canvases. To import a drawing into a note, choose **Import Excalidraw** in the toolbar or type `/Import Excalidraw`. It accepts `.excalidraw` files, Obsidian drawing notes, and Excalidraw PNG or SVG exports with scene data. The drawing becomes a canvas you can keep editing.

When a note is ready, choose **Publish** and pick a Blog article, Knowledge note, or paper note. This creates a draft with the note's text, Mermaid diagrams, images, and canvases, then opens it for review. Nothing goes public until you publish the draft. From an article or note in the dashboard, **Import from notes** fills the body from a note. After you edit the note, **Update from note** imports it again. Embedded files and links to other notes stay private.

### Let AI agents add content

[AGENTS.md](AGENTS.md) explains the content model and the `npm run agent` CLI to Codex, Claude Code, Antigravity, and other agents. The CLI creates notes from Markdown, canvases from `.excalidraw` files, and drafts from Markdown or notes. It never publishes or deletes. Run `npm run agent -- help` for the commands.

### Draw and publish article figures

1. Open an article, engineering note, or paper note in the dashboard. Save a new entry as a draft to enable **Article media**.
2. Choose **Draw diagram** to sketch in Excalidraw. Use **Import drawing** for an existing `.excalidraw` file or an Excalidraw PNG or SVG that contains embedded scene data. Choose **Add image** for a standalone PNG, JPEG, WebP, or SVG.
3. Add alt text and an optional caption, then choose **Save and insert figure**. The editor inserts a Markdown image at the cursor and shows it in the preview. Save the entry to keep the insertion, then publish when ready.
4. Use **Edit drawing** to reopen an editable scene. You can also download the source as an `.excalidraw` file. Image and drawing edits create a new version. The published page keeps its current version until you save updated Markdown.
5. Use **Copy AI brief** to copy your draft, figure descriptions, and text and connections from included diagrams. Paste the brief into your writing assistant to revise the article or outline a YouTube walkthrough. Add the finished video through the entry’s Links field using `YouTube | <video URL>`.

Each upload accepts up to 4 MB, including up to 2 MB of editable scene data. Images are resized as needed to a maximum of 2,400 px on the longest side and stored as WebP. SVG uploads become static illustrations. PostgreSQL stores the illustrations and the private editable sources. Draft assets and editable sources require an administrator session.

## Code structure

- [Validation](src/validation) contains Zod schemas and server-side form parsing by domain.
- [Repositories](src/repositories) define typed interfaces for entry, work, profile, media, and admin account persistence. Their Drizzle implementations own queries, transactions, and version checks.
- [Admin actions](src/app/admin/actions) authorize and validate requests, delegate persistence, and return form errors or revalidate the affected pages.
- [Hooks](src/hooks) manage client-side state for forms, search, Markdown preview and import, and article media. [Components](src/components) render controls, pending feedback, and errors.

### Route handlers

Use [`defineRoute`](src/lib/http/route.ts) for application endpoints. Declare a schema from [validation](src/validation) and how to read its input. Add the [admin read or write guard](src/lib/http/admin.ts) when the endpoint requires an admin session. The write guard also verifies the request origin. The wrapper runs authorization before parsing input and handles shared error responses. Uploads read their multipart body once through a byte limit inside the authorized handler. Auth.js handles its own request parsing and protocol.

Keep session verification and endpoint validation in Route Handlers, following the [Next.js authentication guide](https://nextjs.org/docs/app/guides/authentication#route-handlers) and the [Backend for Frontend guide](https://nextjs.org/docs/app/guides/backend-for-frontend).

## Production

```bash
npm ci
npm run lint
npm run typecheck
npm run build
npm start
```

Use a Node.js deployment with HTTPS and a persistent PostgreSQL database. Set `SITE_URL` and `AUTH_URL` to the production origin and use a distinct session secret. Run migrations and the initial seed once before going live. For Neon, use the pooled URL for `DATABASE_URL` and the direct URL for `DATABASE_MIGRATION_URL`. Keep both values in your local or hosting environment and use `sslmode=verify-full` to verify the endpoint certificate. The dashboard authorizes the single database-backed administrator. Passwords are stored as salted scrypt hashes, and session versions are checked on protected requests. Entry and profile updates check the saved record version to prevent overwriting concurrent edits.

Next.js uses the stable 16.5.1 release. Auth.js uses the pinned v5 beta for its App Router integration. Read [the design and migration notes](docs/design-and-migration.md) for source provenance and items to review before launch.
