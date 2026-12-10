import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { pendingObjectKeys } from "@/repositories/storage-cleanup";
import type { VerifiedUpload, WorkspaceItem } from "@/repositories/workspace";
import { HttpError } from "./http/route";
import { canvasAssetKey, workspaceItemPrefix, workspaceObjectKey } from "./storage/keys";
import { getObjectBytes, headObject, presignGet } from "./storage/r2";
import { canvasAssetRule, uploadPurposes, type UploadPurpose, type WorkspaceItemKind } from "./workspace";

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
 * Confirms canvas images exist and are allowed images. Images still pending since their upload
 * are downloaded once and hashed, because R2 does not check the SHA-256 in the key. Returns their keys.
 */
export async function verifyAssets(hashes: string[]) {
  const unique = [...new Set(hashes)];
  const keys = unique.map(canvasAssetKey);
  if (!keys.length) return keys;
  const pending = await pendingObjectKeys(keys);
  const types: readonly string[] = canvasAssetRule.types;
  await Promise.all(unique.map(async (hash, index) => {
    const key = keys[index];
    const head = await headObject(key);
    if (!head) throw new HttpError("A canvas image upload was not found. Save again.", 409);
    if (head.byteSize > canvasAssetRule.maxBytes || !types.includes(head.contentType ?? "")) {
      throw new HttpError("A canvas image is not an allowed image.", 400);
    }
    if (!pending.has(key)) return;
    const bytes = await getObjectBytes(key);
    if (!bytes || createHash("sha256").update(bytes).digest("hex") !== hash) {
      throw new HttpError("A canvas image does not match its hash. Paste it again.", 400);
    }
  }));
  return keys;
}

/** Signed read URLs for canvas images, by SHA-256. */
export async function assetUrls(hashes: string[]) {
  const unique = [...new Set(hashes)];
  const urls = await Promise.all(unique.map((hash) => presignGet(canvasAssetKey(hash), 300, { cacheControl: "private, max-age=300" })));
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
  return { ...rest, contentUrl, previewUrl };
}

export function itemMetadata(item: WorkspaceItem) {
  const { contentKey, previewKey, ...rest } = item;
  return { ...rest, hasContent: Boolean(contentKey), hasPreview: Boolean(previewKey) };
}
