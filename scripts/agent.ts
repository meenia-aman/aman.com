// Content CLI for AI agents and the terminal. Run `npm run agent -- help`.
//
// It writes to the database and R2 bucket in .env.local through the same repositories and
// checks as the dashboard. It only creates notes, canvases, and draft entries, and only updates
// drafts. It never publishes and never deletes; publishing stays a step for the admin.
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, dirname, extname, isAbsolute, resolve } from "node:path";
import { parseArgs } from "node:util";
import { loadEnvConfig } from "@next/env";
import sharp from "sharp";
import { closeDatabase } from "../src/db/client";
import { mediaReferences } from "../src/lib/article-media";
import type { NoteNode } from "../src/lib/blocks/document";
import { markdownImageUrls, markdownToNote } from "../src/lib/blocks/from-markdown";
import { noteToMarkdown } from "../src/lib/blocks/to-markdown";
import { categories, kinds, type Entry, type Kind } from "../src/lib/content-model";
import { commaList } from "../src/lib/editor-fields";
import { processWorkspaceImage } from "../src/lib/media-upload";
import { compileNoteForEntry, createDraftEntry, createEntryFromNote, draftInput, readNote } from "../src/lib/note-publish";
import { drawingJson, importNote, resolveVaultEmbed, vaultEmbeds } from "../src/lib/obsidian";
import { publishKinds, type PublishKind } from "../src/lib/publishing";
import { assetKey, sceneType, workspaceObjectKey } from "../src/lib/storage/keys";
import { getObjectBytes, headObject, putObject } from "../src/lib/storage/r2";
import { assetRule, pendingUploadTtlMs, uploadPurposes } from "../src/lib/workspace";
import { analyzeNoteUpload, verifyAssets } from "../src/lib/workspace-storage";
import { entryRepository } from "../src/repositories/entries";
import { mediaRepository } from "../src/repositories/media";
import { drainObjectDeletes, registerPendingUpload } from "../src/repositories/storage-cleanup";
import { workspaceRepository, type WorkspaceItem } from "../src/repositories/workspace";
import { uuidSchema } from "../src/validation/common";
import { entrySchema } from "../src/validation/entry";

// Modules read the environment when first used, so loading it here is early enough.
loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

const help = `Usage: npm run agent -- <command> [options]

Read
  list [--kind <kind>]                 Workspace items and entries. Kinds: note, canvas, file, ${kinds.join(", ")}
  read <id>                            A note as Markdown, a canvas's text, or an entry's Markdown body

Workspace (private notes)
  note <file.md> [--title T] [--tags a,b] [--folder <folder-id>]
      Creates a note. Mermaid fences become diagrams, "> [!tip]" becomes a callout, local images
      are uploaded, and a local .excalidraw (or .excalidraw.md) image or ![[embed]] becomes a canvas.
  canvas <file.excalidraw|file.excalidraw.md> [--title T] [--folder <folder-id>]
      Creates a standalone Excalidraw canvas.

Entries (Blog and Knowledge drafts; never published)
  draft <file.md> --kind article|note|paper
      Creates a draft from Markdown with optional YAML frontmatter (title, summary, date, category,
      tags, technologies, takeaways). Local PNG, JPEG, WebP, GIF, or SVG images become figures. A
      sibling <name>.excalidraw next to <name>.png is kept as the figure's editable drawing.
  draft --from-note <note-id> --kind article|note|paper
      Creates a draft from a workspace note, like Publish in the note editor.
  draft <file.md> --update <entry-id>     Replaces a draft's body (and any frontmatter fields).
  draft --from-note <note-id> --update <entry-id>

Options: --json prints machine-readable output.`;

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    kind: { type: "string" }, title: { type: "string" }, tags: { type: "string" }, folder: { type: "string" },
    "from-note": { type: "string" }, update: { type: "string" }, json: { type: "boolean" }, help: { type: "boolean", short: "h" },
  },
});

class UsageError extends Error {}

function print(human: string, data: unknown) {
  console.log(options.json ? JSON.stringify(data, null, 2) : human);
}

function requireId(value: string | undefined, label: string) {
  if (!value || !uuidSchema.safeParse(value).success) throw new UsageError(`Give a valid ${label} id.`);
  return value;
}

function localPath(url: string, baseDir: string) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith("/") || url.startsWith("#")) return null;
  const decoded = decodeURIComponent(url.split(/[?#]/)[0]);
  const path = isAbsolute(decoded) ? decoded : resolve(baseDir, decoded);
  return existsSync(path) ? path : null;
}

const isDrawingPath = (path: string) => /\.excalidraw(?:\.md|\.json)?$/i.test(path);
const imageTypes: Record<string, string> = {
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml",
};

/** Obsidian `![[file]]` embeds become standard image syntax, so one code path handles both. */
function standardEmbeds(markdown: string) {
  let output = markdown;
  for (const embed of vaultEmbeds(markdown)) {
    output = resolveVaultEmbed(output, embed.markup, `![${embed.label.replace(/[[\]]/g, "")}](<${embed.target}>)`);
  }
  return output;
}

function replaceImageUrl(markdown: string, url: string, replacement: string) {
  return markdown.split(`](<${url}>`).join(`](${replacement}`).split(`](${url}`).join(`](${replacement}`);
}

/** Stores an image once in workspace/assets/<sha256> and returns its hash. New uploads are verified at commit. */
async function storeAsset(bytes: Uint8Array, mimeType: string) {
  if (!(assetRule.types as readonly string[]).includes(mimeType)) throw new Error(`Unsupported image type ${mimeType}.`);
  if (bytes.byteLength > assetRule.maxBytes) throw new Error("Images must be under 10 MB.");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const key = assetKey(sha256);
  if (!(await workspaceRepository.knownAssets([sha256])).size && !(await headObject(key))) {
    await registerPendingUpload(key, pendingUploadTtlMs);
    await putObject(key, bytes, mimeType);
  }
  return sha256;
}

/** Uploads an item's content the way the browser does: a pending upload, then a commit that claims it. */
async function commitContent(item: WorkspaceItem, body: string, contentType: string, searchText: string, assets: string[]) {
  const key = workspaceObjectKey(item.kind, item.id, randomUUID(), "content");
  await registerPendingUpload(key, pendingUploadTtlMs);
  await putObject(key, body, contentType);
  const derived = item.kind === "note" ? await analyzeNoteUpload(key) : { searchText, refs: [], assets };
  const result = await workspaceRepository.updateItem(item.id, item.version, {
    content: { key, byteSize: Buffer.byteLength(body), contentType, searchText: derived.searchText, refs: derived.refs, newAssets: await verifyAssets(derived.assets) },
  });
  if (result.status !== "saved") throw new Error(`The ${item.kind} could not be saved (${result.status}).`);
  return result.item;
}

async function createItem(kind: "note" | "canvas", title: string, folderId: string | null) {
  const result = await workspaceRepository.createItem({ kind, title: title.slice(0, 160), folderId });
  if (result.status !== "saved") throw new Error(result.status === "missing-folder" ? "That folder doesn't exist." : `The ${kind} could not be created (${result.status}).`);
  return result.item;
}

async function createCanvas(path: string, title: string, folderId: string | null) {
  const scene = JSON.parse(drawingJson(await readFile(path, "utf8"))) as {
    elements: { type: string; text?: string; isDeleted?: boolean }[];
    files?: Record<string, { mimeType?: string; dataURL?: string; r2Sha256?: string }>;
  };
  // Scenes in R2 reference images by hash, like canvases saved in the dashboard.
  const assets: string[] = [];
  for (const file of Object.values(scene.files ?? {})) {
    const match = /^data:([^;,]+);base64,(.*)$/s.exec(file.dataURL ?? "");
    if (!match) continue;
    file.r2Sha256 = await storeAsset(Buffer.from(match[2], "base64"), match[1]);
    file.dataURL = "";
    assets.push(file.r2Sha256);
  }
  const body = JSON.stringify(scene);
  if (Buffer.byteLength(body) > uploadPurposes["canvas-scene"].maxBytes) throw new Error("The drawing is too large.");
  const searchText = [...new Set(scene.elements.flatMap((element) => element.type === "text" && !element.isDeleted && element.text ? [element.text.replace(/\s+/g, " ").trim()] : []))].join("\n");
  const canvas = await createItem("canvas", title, folderId);
  return commitContent(canvas, body, sceneType, searchText, assets);
}

function drawingName(path: string) {
  return basename(path).replace(/\.excalidraw(?:\.md|\.json)?$/i, "").replace(/[-_]+/g, " ").trim() || "Drawing";
}

async function createNote(path: string) {
  const source = await readFile(path, "utf8");
  const parsed = importNote(source);
  const title = options.title ?? parsed.title ?? basename(path, extname(path));
  const folderId = options.folder ? requireId(options.folder, "folder") : null;
  const markdown = standardEmbeds(parsed.body);
  const baseDir = dirname(path);

  const blocks = new Map<string, NoteNode>();
  const canvases: string[] = [];
  for (const url of markdownImageUrls(markdown)) {
    const file = localPath(url, baseDir);
    if (!file) continue;
    if (isDrawingPath(file)) {
      const canvas = await createCanvas(file, drawingName(file), folderId);
      canvases.push(canvas.id);
      blocks.set(url, { type: "excalidraw", attrs: { itemId: canvas.id } });
    } else if (imageTypes[extname(file).toLowerCase()]) {
      const bytes = await readFile(file);
      const { width = null, height = null } = await sharp(bytes).metadata().catch(() => ({ width: null, height: null }));
      const sha256 = await storeAsset(bytes, imageTypes[extname(file).toLowerCase()]);
      blocks.set(url, { type: "noteImage", attrs: { sha256, alt: basename(file, extname(file)).replace(/[-_]+/g, " "), width, height } });
    }
  }
  const note = markdownToNote(markdown, (url, alt) => {
    const block = blocks.get(url);
    return block?.type === "noteImage" && alt ? { ...block, attrs: { ...block.attrs, alt: alt.slice(0, 240) } } : block ?? null;
  });
  const body = JSON.stringify(note);
  if (Buffer.byteLength(body) > uploadPurposes["note-content"].maxBytes) throw new Error("The note is too large. Split it.");

  let item = await createItem("note", title, folderId);
  // The server derives a note's search text, references, and images from what was stored.
  item = await commitContent(item, body, "application/json", "", []);
  const tags = options.tags ? commaList(options.tags) : commaList(parsed.tags ?? "");
  if (tags.length) {
    const tagged = await workspaceRepository.updateItem(item.id, item.version, { tags: tags.slice(0, 24) });
    if (tagged.status === "saved") item = tagged.item;
  }
  return { item, canvases };
}

function entryKind(): PublishKind {
  const kind = options.kind ?? "";
  if (!(publishKinds as readonly string[]).includes(kind)) throw new UsageError(`Use --kind ${publishKinds.join(", ")}.`);
  return kind as PublishKind;
}

/** Uploads local images in an entry's Markdown as figures and points the Markdown at them. */
async function attachFigures(entryId: string, markdown: string, baseDir: string) {
  let body = standardEmbeds(markdown);
  for (const url of markdownImageUrls(body)) {
    const file = localPath(url, baseDir);
    if (!file) continue;
    if (isDrawingPath(file)) {
      throw new Error(`${basename(file)}: entries need an image of the drawing. Export it as PNG next to the .excalidraw file and reference the PNG, or use "note" and publish the note from the dashboard.`);
    }
    const type = imageTypes[extname(file).toLowerCase()];
    if (!type) continue;
    const sibling = [".excalidraw", ".excalidraw.json"].map((suffix) => file.slice(0, -extname(file).length) + suffix).find(existsSync);
    const scene = sibling ? drawingJson(await readFile(sibling, "utf8")) : null;
    const image = await processWorkspaceImage(await readFile(file), type, Boolean(scene));
    const alt = basename(file, extname(file)).replace(/[-_]+/g, " ").slice(0, 240);
    const result = await mediaRepository.upload(entryId, { alt, caption: "", sceneContext: [], image, imageSource: null, scene });
    if (result.status !== "saved") throw new Error(`${basename(file)} could not be attached (${result.status}).`);
    body = replaceImageUrl(body, url, `/media/${result.asset.id}`);
  }
  return body;
}

async function editableDraft(id: string) {
  const entry = await entryRepository.findEditable(id);
  if (!entry) throw new Error("Entry not found.");
  if (entry.status !== "draft") throw new Error(`“${entry.title}” is ${entry.status}. The CLI only changes drafts; edit it in the dashboard.`);
  return entry;
}

async function saveDraft(entry: Entry, changes: Partial<Entry>) {
  const { id, version } = entry;
  const next: Partial<Entry> = { ...entry, ...changes, status: "draft" };
  delete next.id;
  delete next.version;
  delete next.sourceItemId;
  const parsed = entrySchema.safeParse(next);
  if (!parsed.success) throw new Error(parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; "));
  const saved = await entryRepository.update(id, version, parsed.data, [...new Set([...mediaReferences(parsed.data.body), ...(parsed.data.coverMediaId ? [parsed.data.coverMediaId] : [])])]);
  if (!saved || saved === "missing-media") throw new Error("The draft changed while saving or references missing media. Try again.");
}

function frontmatterChanges(parsed: ReturnType<typeof importNote>): Partial<Entry> {
  return {
    ...(parsed.title ? { title: parsed.title.slice(0, 120) } : {}),
    ...(parsed.summary ? { summary: parsed.summary.slice(0, 320) } : {}),
    ...(parsed.contentDate ? { contentDate: parsed.contentDate } : {}),
    ...(parsed.tags ? { tags: commaList(parsed.tags) } : {}),
    ...(parsed.articleCategory ? { articleCategory: parsed.articleCategory.slice(0, 60) } : {}),
    ...(parsed.technologies ? { technologies: commaList(parsed.technologies) } : {}),
    ...(parsed.takeaways ? { takeaways: parsed.takeaways.split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 10) } : {}),
  };
}

const editPath = (id: string) => `${process.env.SITE_URL ?? "http://localhost:3000"}/admin/entries/${id}`;

async function draft() {
  const fromNote = options["from-note"];
  const update = options.update ? requireId(options.update, "entry") : undefined;
  if (fromNote) requireId(fromNote, "note");

  if (fromNote && update) {
    const entry = await editableDraft(update);
    const compiled = await compileNoteForEntry(entry.id, fromNote);
    await saveDraft(entry, { body: compiled.markdown });
    await entryRepository.linkSource(entry.id, fromNote);
    return print(`Updated draft ${entry.id} from note “${compiled.note.title}”.\n${compiled.warnings.join("\n")}\nReview: ${editPath(entry.id)}`, { entryId: entry.id, warnings: compiled.warnings });
  }
  if (fromNote) {
    const { entryId, warnings } = await createEntryFromNote(fromNote, entryKind());
    return print(`Created draft ${entryId}.\n${warnings.join("\n")}\nReview: ${editPath(entryId)}`, { entryId, warnings });
  }

  const path = positionals[1] && resolve(positionals[1]);
  if (!path || !existsSync(path)) throw new UsageError("Give a Markdown file, or --from-note <note-id>.");
  const parsed = importNote(await readFile(path, "utf8"));
  if (!parsed.body) throw new Error("The Markdown file is empty.");

  if (update) {
    const entry = await editableDraft(update);
    const body = await attachFigures(entry.id, parsed.body, dirname(path));
    await saveDraft(entry, { ...frontmatterChanges(parsed), body });
    return print(`Updated draft ${entry.id}.\nReview: ${editPath(entry.id)}`, { entryId: entry.id });
  }

  const kind = entryKind();
  const title = parsed.title ?? basename(path, extname(path));
  const input = { ...draftInput(kind, title, parsed.summary ?? "", commaList(parsed.tags ?? "")), ...frontmatterChanges(parsed) };
  if (kind !== "article") Object.assign(input, { articleCategory: "", technologies: [], takeaways: [] });
  const created = await createDraftEntry(input);
  try {
    const entry = await entryRepository.findEditable(created.id);
    const body = await attachFigures(created.id, parsed.body, dirname(path));
    await saveDraft(entry!, { body });
  } catch (error) {
    await entryRepository.delete(created.id, 1).catch(() => undefined);
    throw error;
  }
  print(`Created ${categories[kind].label.toLowerCase()} draft ${created.id} (/${categories[kind].section}/${input.slug} once published).\nReview: ${editPath(created.id)}`, { entryId: created.id, slug: input.slug });
}

async function list() {
  const kind = options.kind;
  const [tree, entries] = await Promise.all([workspaceRepository.tree(), Promise.all([entryRepository.listAdminContent(), entryRepository.listAdminArticles()])]);
  const folders = new Map(tree.folders.map((folder) => [folder.id, folder]));
  const folderPath = (id: string | null): string => {
    const folder = id ? folders.get(id) : undefined;
    return folder ? `${folderPath(folder.parentId)}${folder.name}/` : "";
  };
  const items = tree.items.filter((item) => !kind || item.kind === kind)
    .map((item) => ({ id: item.id, kind: item.kind, title: item.title, path: folderPath(item.folderId) }));
  const allEntries = [
    ...entries[1].map((article) => ({ id: article.id, kind: "article" as Kind, title: article.title, status: article.status, slug: article.slug })),
    ...entries[0].map((entry) => ({ id: entry.id, kind: entry.kind, title: entry.title, status: entry.status, slug: entry.slug })),
  ].filter((entry) => !kind || entry.kind === kind);
  print([
    "Workspace", ...items.map((item) => `  ${item.id}  ${item.kind.padEnd(6)}  ${item.path}${item.title}`),
    "", "Entries", ...allEntries.map((entry) => `  ${entry.id}  ${entry.kind.padEnd(12)}  ${entry.status.padEnd(9)}  ${entry.slug}  ${entry.title}`),
    "", "Folders", ...tree.folders.map((folder) => `  ${folder.id}  ${folderPath(folder.id)}`),
  ].join("\n"), { items, entries: allEntries, folders: tree.folders.map((folder) => ({ id: folder.id, path: folderPath(folder.id) })) });
}

async function read() {
  const id = requireId(positionals[1], "item or entry");
  const note = await readNote(id);
  if (note) {
    const markdown = noteToMarkdown(note.doc, {
      image: (sha256, alt) => `![${alt}](/api/admin/workspace/assets/${sha256})`,
      canvas: (itemId) => `[Canvas](/admin/notes/${itemId})`,
      embed: (itemId, blockId, embedKind) => `> Embedded ${blockId ? "block" : embedKind}: /admin/notes/${itemId}${blockId ? `#block-${blockId}` : ""}`,
      link: (href) => href,
    });
    return print(`# ${note.item.title}\n\n${markdown}`, { id, kind: "note", title: note.item.title, tags: note.item.tags, markdown });
  }
  const item = await workspaceRepository.findItem(id);
  if (item?.kind === "canvas") {
    const bytes = item.contentKey ? await getObjectBytes(item.contentKey) : null;
    const scene = bytes ? JSON.parse(Buffer.from(bytes).toString("utf8")) as { elements?: { type: string; text?: string; isDeleted?: boolean }[] } : { elements: [] };
    const text = (scene.elements ?? []).filter((element) => element.type === "text" && !element.isDeleted).map((element) => element.text);
    return print(`Canvas “${item.title}” text:\n${text.join("\n")}`, { id, kind: "canvas", title: item.title, text });
  }
  const entry = await entryRepository.findEditable(id);
  if (entry) return print(`# ${entry.title} (${entry.kind}, ${entry.status})\n\n${entry.body}`, { ...entry });
  throw new Error("No note, canvas, or entry has that id.");
}

async function main() {
  const command = positionals[0];
  if (!command || options.help || command === "help") return console.log(help);
  switch (command) {
    case "list": return list();
    case "read": return read();
    case "note": {
      const path = positionals[1] && resolve(positionals[1]);
      if (!path || !existsSync(path)) throw new UsageError("Give a Markdown file.");
      const { item, canvases } = await createNote(path);
      return print(`Created note ${item.id} “${item.title}”${canvases.length ? ` with ${canvases.length} canvas(es)` : ""}.\nOpen: ${process.env.SITE_URL ?? "http://localhost:3000"}/admin/notes/${item.id}`, { id: item.id, canvases });
    }
    case "canvas": {
      const path = positionals[1] && resolve(positionals[1]);
      if (!path || !existsSync(path)) throw new UsageError("Give an .excalidraw file.");
      const canvas = await createCanvas(path, options.title ?? drawingName(path), options.folder ? requireId(options.folder, "folder") : null);
      return print(`Created canvas ${canvas.id} “${canvas.title}”. Its preview is generated the first time it opens in the dashboard.`, { id: canvas.id });
    }
    case "draft": return draft();
    default: throw new UsageError(`Unknown command “${command}”.`);
  }
}

main().then(async () => {
  await drainObjectDeletes().catch(() => undefined);
}).catch((error: unknown) => {
  console.error(error instanceof UsageError ? `${error.message}\n\n${help}` : `Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}).finally(() => closeDatabase());
