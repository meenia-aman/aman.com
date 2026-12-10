// Browser helpers for the admin workspace API.
import type { ItemJson, PresignJson, UploadPurpose } from "./workspace";

export class WorkspaceApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function workspaceApi<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({ error: undefined }));
    throw new WorkspaceApiError(error || (response.status === 404 ? "This item no longer exists." : "The request failed. Try again."), response.status);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export function patchItem(id: string, body: Record<string, unknown> & { version: number }) {
  return workspaceApi<ItemJson>(`/api/admin/workspace/items/${id}`, "PATCH", body);
}

export function itemPath(id: string) {
  return `/admin/notes/${id}`;
}

export function itemObjectPath(id: string, field: "content" | "preview") {
  return `/api/admin/workspace/items/${id}/${field}`;
}

/** Uploads `blob` straight to R2 through a presigned URL and returns the key to commit. */
export async function uploadObject(itemId: string, purpose: UploadPurpose, blob: Blob, contentType = blob.type) {
  const presign = await workspaceApi<PresignJson>("/api/admin/storage/presign", "POST", {
    itemId, purpose, contentType, byteSize: blob.size,
  });
  await putToR2(presign, blob);
  return presign.objectKey;
}

/** Uploads a canvas image once per SHA-256. Resolves when R2 has it. */
export async function uploadCanvasAsset(itemId: string, sha256: string, blob: Blob) {
  const presign = await workspaceApi<PresignJson>("/api/admin/storage/presign", "POST", {
    itemId, purpose: "canvas-asset", sha256, contentType: blob.type, byteSize: blob.size,
  });
  if (!presign.exists) await putToR2(presign, blob, true);
}

async function putToR2({ uploadUrl, headers }: PresignJson, blob: Blob, sharedObject = false) {
  if (!uploadUrl) throw new Error("The upload could not be started.");
  const response = await fetch(uploadUrl, { method: "PUT", headers, body: blob });
  // 412: a create-only upload of a shared object that another save stored first.
  if (response.ok || (sharedObject && response.status === 412)) return;
  throw new Error("The upload to storage failed. Check your connection and try again.");
}

export async function sha256Hex(blob: Blob) {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
