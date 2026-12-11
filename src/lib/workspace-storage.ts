import "server-only";
import { randomUUID } from "node:crypto";
import { pendingObjectKeys } from "@/repositories/storage-cleanup";
import { parseNoteDocument } from "@/validation/blocks";
import { workspaceRepository, type VerifiedAsset, type VerifiedUpload, type WorkspaceItem } from "@/repositories/workspace";
import { analyzeNote, maxNoteImages, maxNoteRefs } from "./blocks/document";
import { HttpError } from "./http/route";
import { assetKey, workspaceItemPrefix, workspaceObjectKey } from "./storage/keys";
import { getObjectBytes, hashObject, headObject, presignGet } from "./storage/r2";
import { assetRule, uploadPurposes, type UploadPurpose, type WorkspaceItemKind } from "./workspace";

type Field = "content" | "preview";

const keyPatterns: Record<Field, RegExp> = {
  content: /^[0-9a-f-]{36}(?:\.blocks\.json|\.excalidraw)?$/,
  preview: /^[0-9a-f-]{36}\.preview$/,
};
// Types a browser may render from the R2 origin. Everything else downloads.
const inlineTypes = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp", "image/gif", "text/plain"]);
const readTtlSeconds = 120;

export function purposeFor(kind: WorkspaceItemKind, field: Field): UploadPurpose | undefined {
  return (Object.keys(uploadPurposes) as UploadPurpose[])
    .find((purpose) => uploadPurposes[purpose].kind === kind && uploadPurposes[purpose].field === field);
}

export function newUploadKey(kind: WorkspaceItemKind, itemId: string, field: Field) {
  return workspaceObjectKey(kind, itemId, randomUUID(), field);
}

/** Confirms a client-reported key belongs to this item and the uploaded object exists within its limits. */
export async function verifyUpload(item: Pick<WorkspaceItem, "id" | "kind">, field: Field, key: string): Promise<VerifiedUpload> {
  const purpose = purposeFor(item.kind, field);
  const prefix = workspaceItemPrefix(item.kind, item.id);
  if (!purpose || !key.startsWith(prefix) || !keyPatterns[field].test(key.slice(prefix.length))) {
    throw new HttpError(`The ${field} upload does not belong to this item.`, 400);
  }
  const head = await headObject(key);
  if (!head) throw new HttpError(`The ${field} upload was not found. Upload it again.`, 409);
  const rule = uploadPurposes[purpose];
  const types: readonly string[] | null = rule.types;
  const contentType = head.contentType?.toLowerCase() ?? "application/octet-stream";
  if (head.byteSize > rule.maxBytes || (types && !types.includes(contentType))) {
    throw new HttpError(`The ${field} upload is not a valid ${purpose} object.`, 400);
  }
  return { key, byteSize: head.byteSize, contentType };
}

// Bounds the memory and time one save spends checking newly uploaded images.
const assetVerifyBudgetBytes = 64 * 1024 * 1024;
const assetVerifyConcurrency = 4;

/**
 * Checks every image a save references. Images verified before are accepted. New ones must be
 * pending uploads that exist, are allowed images, and match the SHA-256 in their key, which R2
 * does not check. Returns the new ones for the commit to claim and record.
 */
export async function verifyAssets(hashes: string[]): Promise<VerifiedAsset[]> {
  const unique = [...new Set(hashes)];
  const known = await workspaceRepository.knownAssets(unique);
  const fresh = unique.filter((hash) => !known.has(hash));
  if (!fresh.length) return [];
  const pending = await pendingObjectKeys(fresh.map(assetKey));
  const types: readonly string[] = assetRule.types;

  const heads = await Promise.all(fresh.map(async (sha256) => {
    const key = assetKey(sha256);
    const head = pending.has(key) ? await headObject(key) : null;
    if (!head) throw new HttpError("An image in this item was never uploaded or has expired. Remove it or paste it again.", 409);
    const mimeType = head.contentType ?? "";
    if (head.byteSize > assetRule.maxBytes || !types.includes(mimeType)) {
      throw new HttpError("An image is not an allowed image type or is too large.", 400);
    }
    return { sha256, key, byteSize: head.byteSize, mimeType };
  }));
  if (heads.reduce((total, head) => total + head.byteSize, 0) > assetVerifyBudgetBytes) {
    throw new HttpError("Too many new images to save at once. Save after adding a few at a time.", 413);
  }

  const queue = [...heads];
  await Promise.all(Array.from({ length: assetVerifyConcurrency }, async () => {
    for (let asset = queue.shift(); asset; asset = queue.shift()) {
      if (await hashObject(asset.key) !== asset.sha256) throw new HttpError("An image does not match its hash. Paste it again.", 400);
    }
  }));
  return heads;
}

/** Reads an uploaded note from R2 and derives its search text, references, and images. */
export async function analyzeNoteUpload(key: string) {
  const bytes = await getObjectBytes(key);
  const note = bytes && parseNoteDocument(Buffer.from(bytes).toString("utf8"));
  if (!note) throw new HttpError("The note content is not a valid note document.", 400);
  let analysis: ReturnType<typeof analyzeNote>;
  try {
    analysis = analyzeNote(note.doc);
  } catch {
    throw new HttpError("The note is nested too deeply.", 400);
  }
  if (analysis.refs.length > maxNoteRefs) throw new HttpError(`A note can reference up to ${maxNoteRefs} items. Split this note.`, 400);
  if (analysis.assets.length > maxNoteImages) throw new HttpError(`A note can hold up to ${maxNoteImages} images. Split this note.`, 400);
  return analysis;
}

/** Signed read URLs for canvas images, by SHA-256. */
export async function assetUrls(hashes: string[]) {
  const unique = [...new Set(hashes)];
  const urls = await Promise.all(unique.map((hash) => presignGet(assetKey(hash), 300, { cacheControl: "private, max-age=300" })));
  return Object.fromEntries(unique.map((hash, index) => [hash, urls[index]]));
}

function disposition(item: WorkspaceItem, download = false) {
  const name = item.fileName ?? item.title;
  const ascii = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  const type = !download && item.mimeType && inlineTypes.has(item.mimeType) ? "inline" : "attachment";
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/** The rules a relayed upload must meet, from its key. Undefined for keys no presign issues. */
export function relayRule(key: string): { types: readonly string[] | null; maxBytes: number; sha256?: string } | undefined {
  const asset = /^workspace\/assets\/([0-9a-f]{64})$/.exec(key);
  if (asset) return { types: assetRule.types, maxBytes: assetRule.maxBytes, sha256: asset[1] };
  const match = /^workspace\/(notes|canvases|files)\/[0-9a-f-]{36}\/([0-9a-f-]{36})(\.blocks\.json|\.excalidraw|\.preview)?$/.exec(key);
  if (!match) return undefined;
  const [, dir, , suffix = ""] = match;
  const purpose: UploadPurpose | undefined = dir === "notes" ? (suffix === ".blocks.json" ? "note-content" : undefined)
    : dir === "canvases" ? (suffix === ".excalidraw" ? "canvas-scene" : suffix === ".preview" ? "canvas-preview" : undefined)
      : suffix === "" ? "file" : undefined;
  return purpose && { types: uploadPurposes[purpose].types, maxBytes: uploadPurposes[purpose].maxBytes };
}

/** Headers for streaming an item's content or preview through the app. */
export function relayHeaders(item: WorkspaceItem, field: Field, download = false): Record<string, string> {
  return {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    ...(field === "content" && item.kind === "file" ? { "Content-Disposition": disposition(item, download) } : {}),
  };
}

/** A signed URL for an item's content or preview, or null if it has none. */
export async function itemObjectUrl(item: WorkspaceItem, field: Field, download = false) {
  const key = field === "content" ? item.contentKey : item.previewKey;
  if (!key) return null;
  return presignGet(key, readTtlSeconds, {
    cacheControl: "private, no-store",
    contentDisposition: field === "content" && item.kind === "file" ? disposition(item, download) : undefined,
  });
}

/** Short-lived signed read URLs for an admin client. Keys are never sent to the browser. */
export async function itemForClient(item: WorkspaceItem) {
  const { contentKey, previewKey, ...rest } = item;
  const options = { cacheControl: "private, no-store" };
  const [contentUrl, previewUrl] = await Promise.all([
    contentKey ? presignGet(contentKey, readTtlSeconds, {
      ...options, contentDisposition: item.kind === "file" ? disposition(item) : undefined,
    }) : null,
    previewKey ? presignGet(previewKey, readTtlSeconds, options) : null,
  ]);
  return { ...rest, contentUrl, previewUrl, hasPreview: Boolean(previewKey) };
}

export function itemMetadata(item: WorkspaceItem) {
  const { contentKey, previewKey, ...rest } = item;
  return { ...rest, hasContent: Boolean(contentKey), hasPreview: Boolean(previewKey) };
}
