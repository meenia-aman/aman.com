import "server-only";
import { randomUUID } from "node:crypto";
import type { VerifiedUpload, WorkspaceItem } from "@/repositories/workspace";
import { HttpError } from "./http/route";
import { workspaceItemPrefix, workspaceObjectKey } from "./storage/keys";
import { headObject, presignGet } from "./storage/r2";
import { uploadPurposes, type UploadPurpose, type WorkspaceItemKind } from "./workspace";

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

function disposition(item: WorkspaceItem) {
  const name = item.fileName ?? item.title;
  const ascii = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  const type = item.mimeType && inlineTypes.has(item.mimeType) ? "inline" : "attachment";
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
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
