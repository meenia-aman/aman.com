import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { pendingObjectKeys } from "@/repositories/storage-cleanup";
import { parseNoteDocument } from "@/validation/blocks";
import type { VerifiedUpload, WorkspaceItem } from "@/repositories/workspace";
import { analyzeNote } from "./blocks/document";
import { HttpError } from "./http/route";
import { assetKey, workspaceItemPrefix, workspaceObjectKey } from "./storage/keys";
import { getObjectBytes, headObject, presignGet } from "./storage/r2";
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

/**
 * Checks images uploaded since they were presigned: each must exist, be an allowed image, and
 * match the SHA-256 in its key, which R2 does not check. Images committed earlier were checked
 * then. Returns the pending keys for the commit to claim.
 */
export async function verifyAssets(hashes: string[]) {
  const keys = [...new Set(hashes)].map(assetKey);
  const pending = await pendingObjectKeys(keys);
  const types: readonly string[] = assetRule.types;
  await Promise.all([...pending].map(async (key) => {
    const head = await headObject(key);
    if (!head) throw new HttpError("An image upload was not found. Save again.", 409);
    if (head.byteSize > assetRule.maxBytes || !types.includes(head.contentType ?? "")) {
      throw new HttpError("An image is not an allowed image type or is too large.", 400);
    }
    const bytes = await getObjectBytes(key);
    if (!bytes || createHash("sha256").update(bytes).digest("hex") !== key.slice(key.lastIndexOf("/") + 1)) {
      throw new HttpError("An image does not match its hash. Paste it again.", 400);
    }
  }));
  return [...pending];
}

/** Reads an uploaded note from R2 and derives its search text, references, and images. */
export async function analyzeNoteUpload(key: string) {
  const bytes = await getObjectBytes(key);
  const note = bytes && parseNoteDocument(Buffer.from(bytes).toString("utf8"));
  if (!note) throw new HttpError("The note content is not a valid note document.", 400);
  try {
    return analyzeNote(note.doc);
  } catch {
    throw new HttpError("The note is nested too deeply.", 400);
  }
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
