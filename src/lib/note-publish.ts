import "server-only";
// Copies a workspace note into a Blog or Knowledge entry.
//
// Nothing here publishes: new entries are drafts and imports into an existing entry only return
// Markdown for the editor, which the admin reviews and saves. Workspace images and canvas
// previews are copied into the entry's media so the public page never reads workspace objects.
import { figureMarkdown, maxSceneBytes, mediaReferences, type ArticleMedia } from "./article-media";
import { findBlock, emptyNote, type NoteNode } from "./blocks/document";
import { noteDependencies, noteSummary, noteToMarkdown } from "./blocks/to-markdown";
import type { EntryInput } from "./content-model";
import { toSlug } from "./editor-fields";
import type { CompiledNoteJson, PublishKind } from "./publishing";
import { HttpError } from "./http/route";
import { drawingContext } from "./media-request";
import { processWorkspaceImage } from "./media-upload";
import { assetKey } from "./storage/keys";
import { getObjectBytes, headObject } from "./storage/r2";
import { entryRepository } from "@/repositories/entries";
import { mediaRepository } from "@/repositories/media";
import { postgresErrorCode } from "@/repositories/postgres-error";
import { workspaceRepository, type WorkspaceItem } from "@/repositories/workspace";
import { parseNoteDocument } from "@/validation/blocks";

const maxEmbeddedNotes = 50;
const maxBodyLength = 180_000;

/** A live note and its document, or undefined if it is missing, trashed, or not a note. */
export async function readNote(itemId: string): Promise<{ item: WorkspaceItem; doc: NoteNode } | undefined> {
  const item = await workspaceRepository.findItem(itemId);
  if (!item || item.kind !== "note" || item.archivedAt) return undefined;
  if (!item.contentKey) return { item, doc: emptyNote().doc };
  const bytes = await getObjectBytes(item.contentKey);
  const note = bytes && parseNoteDocument(Buffer.from(bytes).toString("utf8"));
  if (!note) throw new HttpError(`The note “${item.title}” could not be read.`, 502);
  return { item, doc: note.doc };
}

/** The canvas scene with its workspace images inlined, if it fits the 2 MB editable-scene limit. */
async function portableScene(canvas: WorkspaceItem): Promise<string | null> {
  if (!canvas.contentKey) return null;
  const bytes = await getObjectBytes(canvas.contentKey);
  if (!bytes) return null;
  try {
    const scene = JSON.parse(Buffer.from(bytes).toString("utf8")) as { files?: Record<string, { mimeType?: string; dataURL?: string; r2Sha256?: string }> };
    let size = bytes.byteLength;
    for (const file of Object.values(scene.files ?? {})) {
      if (!file.r2Sha256) continue;
      const head = await headObject(assetKey(file.r2Sha256));
      size += Math.ceil((head?.byteSize ?? Infinity) * 4 / 3);
      if (size > maxSceneBytes) return null;
      const image = await getObjectBytes(assetKey(file.r2Sha256));
      if (!image) return null;
      file.dataURL = `data:${file.mimeType ?? head?.contentType ?? "image/png"};base64,${Buffer.from(image).toString("base64")}`;
      delete file.r2Sha256;
    }
    const text = JSON.stringify(scene);
    return Buffer.byteLength(text) <= maxSceneBytes ? text : null;
  } catch {
    return null;
  }
}

function sceneContext(scene: string | null) {
  try {
    return drawingContext(scene);
  } catch {
    return [];
  }
}

async function addFigure(entryId: string, upload: Parameters<typeof mediaRepository.upload>[1]) {
  const result = await mediaRepository.upload(entryId, upload);
  if (result.status === "saved") return result.asset;
  if (result.status === "limit-reached") throw new HttpError("This entry has 30 attachments. Remove unused ones in Article media or split the note.", 409);
  throw new HttpError("Save the article or note as a draft before importing a note.", 404);
}

/**
 * Compiles a note, and the notes it embeds, into Markdown for `entryId`. Images and canvases are
 * copied into the entry's media the first time and reused after that.
 */
export async function compileNoteForEntry(entryId: string, noteId: string): Promise<CompiledNoteJson> {
  const root = await readNote(noteId);
  if (!root) throw new HttpError("That note no longer exists or is in the trash.", 404);

  const docs = new Map<string, NoteNode>([[noteId, root.doc]]);
  const items = new Map<string, WorkspaceItem>([[noteId, root.item]]);
  const images = new Map<string, string>();
  const canvases = new Set<string>();
  const warnings = new Set<string>();
  const loadItem = async (id: string) => {
    if (!items.has(id)) {
      const item = await workspaceRepository.findItem(id);
      if (item && !item.archivedAt) items.set(id, item);
    }
    return items.get(id);
  };

  // Walk embeds breadth-first, as deep as the compiler inlines them.
  let level = [root.doc];
  for (let depth = 0; depth <= 3 && level.length; depth += 1) {
    const next: NoteNode[] = [];
    for (const doc of level) {
      const deps = noteDependencies(doc);
      for (const [sha256, alt] of deps.images) if (!images.has(sha256)) images.set(sha256, alt);
      deps.canvases.forEach((id) => canvases.add(id));
      for (const embed of deps.embeds) {
        if (embed.kind !== "note") {
          const item = await loadItem(embed.itemId);
          warnings.add(`Left out the file “${item?.title ?? "unknown"}”: files stay private. Add it in Article media if it should be public.`);
          continue;
        }
        if (docs.has(embed.itemId) || depth === 3) continue;
        if (docs.size >= maxEmbeddedNotes) throw new HttpError(`This note embeds more than ${maxEmbeddedNotes} notes. Split it first.`, 413);
        const loaded = await readNote(embed.itemId);
        if (!loaded) {
          warnings.add("Left out an embedded note that is in the trash or was deleted.");
          continue;
        }
        docs.set(embed.itemId, loaded.doc);
        items.set(embed.itemId, loaded.item);
        next.push(loaded.doc);
      }
    }
    level = next;
  }

  const sources = new Map<string, () => Promise<ArticleMedia | null>>();
  for (const [sha256, alt] of images) {
    sources.set(`asset:${sha256}`, async () => {
      const key = assetKey(sha256);
      const [head, bytes] = await Promise.all([headObject(key), getObjectBytes(key)]);
      if (!head || !bytes) {
        warnings.add(`Left out an image that is missing from storage${alt ? ` (“${alt}”)` : ""}.`);
        return null;
      }
      const image = await processWorkspaceImage(bytes, head.contentType ?? "", false);
      return addFigure(entryId, { alt: (alt || "Image").slice(0, 240), caption: "", sceneContext: [], image, imageSource: null, scene: null, sourceKey: `asset:${sha256}` });
    });
  }
  const canvasSources = new Map<string, string>();
  for (const id of canvases) {
    const canvas = await loadItem(id);
    if (!canvas || canvas.kind !== "canvas") {
      warnings.add("Left out a canvas that is in the trash or was deleted.");
      continue;
    }
    if (!canvas.previewKey) {
      warnings.add(`Left out the canvas “${canvas.title}”: it has no preview yet. Open it in Notes once to create one, then import again.`);
      continue;
    }
    const sourceKey = `canvas:${canvas.previewKey}`;
    canvasSources.set(id, sourceKey);
    sources.set(sourceKey, async () => {
      const [head, bytes] = await Promise.all([headObject(canvas.previewKey!), getObjectBytes(canvas.previewKey!)]);
      if (!head || !bytes) {
        warnings.add(`Left out the canvas “${canvas.title}”: its preview is missing. Open and save it again.`);
        return null;
      }
      const scene = await portableScene(canvas);
      const image = await processWorkspaceImage(bytes, head.contentType ?? "", true);
      return addFigure(entryId, {
        alt: canvas.title.slice(0, 240), caption: "", sceneContext: sceneContext(scene), image, imageSource: null, scene, sourceKey,
      });
    });
  }

  // Reuse figures copied by an earlier import; copy the rest one at a time to respect the entry's media limit.
  const media = await mediaRepository.findBySource(entryId, [...sources.keys()]);
  for (const [sourceKey, copy] of sources) {
    if (media.has(sourceKey)) continue;
    const asset = await copy();
    if (asset) media.set(sourceKey, asset);
  }

  const figure = (sourceKey: string | undefined) => {
    const asset = sourceKey ? media.get(sourceKey) : undefined;
    return asset ? figureMarkdown(asset) : null;
  };
  const markdown = noteToMarkdown(root.doc, {
    image: (sha256) => figure(`asset:${sha256}`),
    canvas: (itemId) => figure(canvasSources.get(itemId)),
    embed: (itemId, blockId) => {
      const doc = docs.get(itemId);
      if (!doc) return null;
      if (!blockId) return doc.content ?? [];
      const found = findBlock(doc, blockId);
      return found ? [found] : null;
    },
    // Workspace links would lead readers to the private dashboard, so they become plain text.
    link: (href) => href.startsWith("/admin") || href.startsWith("#block-") ? null : href,
  });
  if (markdown.length > maxBodyLength) throw new HttpError("The note is longer than an entry can be (180,000 characters). Split it first.", 413);

  return {
    markdown,
    media: await mediaRepository.list(entryId),
    warnings: [...warnings],
    note: { id: noteId, title: root.item.title, tags: root.item.tags, summary: noteSummary(root.doc) },
  };
}

/** A blank draft for `kind`, to fill in. */
export function draftInput(kind: PublishKind, title: string, summary: string, tags: string[]): EntryInput {
  return {
    kind, slug: "", title: title.slice(0, 120).trim() || "Untitled", summary: (summary || title).slice(0, 320), body: "", status: "draft",
    visual: "none", label: "", period: "", contentDate: null, tags: tags.slice(0, 24), links: [], featured: false, sortOrder: 100,
    articleCategory: "", technologies: [], takeaways: [], coverMediaId: null,
  };
}

/** Creates a draft, adding -2, -3, … to the slug (from `input.slug` or the title) until it is unique in its section. */
export async function createDraftEntry(input: EntryInput) {
  const base = toSlug(input.slug || input.title) || "untitled";
  for (let attempt = 1; ; attempt += 1) {
    input.slug = attempt === 1 ? base : `${base.slice(0, 90).replace(/-$/, "")}-${attempt}`;
    try {
      const entry = await entryRepository.create({ ...input, status: "draft" });
      if (!entry) throw new HttpError("The entry could not be created.", 500);
      return entry;
    } catch (error) {
      if (postgresErrorCode(error) !== "23505" || attempt >= 20) throw error;
    }
  }
}

/** Creates a draft entry from a note and fills it. Returns the new entry's id. */
export async function createEntryFromNote(noteId: string, kind: PublishKind) {
  const root = await readNote(noteId);
  if (!root) throw new HttpError("That note no longer exists or is in the trash.", 404);
  const input = draftInput(kind, root.item.title, noteSummary(root.doc), root.item.tags);

  const entry = await createDraftEntry(input);
  try {
    const compiled = await compileNoteForEntry(entry.id, noteId);
    const saved = await entryRepository.update(entry.id, 1, { ...input, body: compiled.markdown }, mediaReferences(compiled.markdown));
    if (!saved || saved === "missing-media") throw new HttpError("The entry could not be filled from the note. Try again.", 409);
    await entryRepository.linkSource(entry.id, noteId);
    return { entryId: entry.id, warnings: compiled.warnings };
  } catch (error) {
    // Don't leave an empty draft behind. Its copied media is removed with it.
    await entryRepository.delete(entry.id, 1).catch(() => undefined);
    throw error;
  }
}
