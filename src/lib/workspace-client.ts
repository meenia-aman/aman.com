// Browser helpers for the admin workspace API.
import type { ItemJson, PresignJson, UploadPurpose } from "./workspace";

export class WorkspaceApiError extends Error {
  /** `status` is 0 when the request got no response. */
  constructor(message: string, readonly status: number, options?: ErrorOptions) {
    super(message, options);
  }
}

const offlineMessage = "Can't reach the server. Check your connection, then try again.";
const retryDelaysMs = [600, 1800];

/** True for errors where the request never got a response, such as a dropped connection. */
export function isNetworkError(error: unknown) {
  return error instanceof TypeError || (error instanceof WorkspaceApiError && error.status === 0);
}

/**
 * fetch, retried after a network failure when repeating the request is safe. A request that
 * never got a response becomes a WorkspaceApiError with status 0 and a readable message,
 * instead of the browser's "Failed to fetch".
 */
async function send(url: string, init: RequestInit, retry: boolean) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await fetch(url, init);
    } catch (error) {
      if (init.signal?.aborted) throw init.signal.reason ?? error;
      if (!retry || attempt >= retryDelaysMs.length) {
        throw new WorkspaceApiError(navigator.onLine === false ? "You're offline. Reconnect, then try again." : offlineMessage, 0, { cause: error });
      }
      await new Promise((resolve) => setTimeout(resolve, retryDelaysMs[attempt]));
    }
  }
}

// Reads and presigning change nothing that a repeat would break, so they retry on their own.
const safeToRetry = (method: string, path: string) => method === "GET" || path === "/api/admin/storage/presign" || path === "/api/admin/workspace/assets";

/** True when a request was cancelled with an AbortSignal, which callers ignore. */
export function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

/** `signal` cancels the request, for example when a newer request for the same data starts. */
export async function workspaceApi<T>(path: string, method = "GET", body?: unknown, { signal }: { signal?: AbortSignal } = {}): Promise<T> {
  const response = await send(path, {
    method,
    signal,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }, safeToRetry(method, path));
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({ error: undefined }));
    throw new WorkspaceApiError(error || (response.status === 404 ? "This item no longer exists." : "The request failed. Try again."), response.status);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

// Some browsers can't reach R2 directly: a network or DNS that blocks it, an extension, or an
// origin the bucket's CORS policy doesn't list (such as 127.0.0.1 or a LAN address). After the
// first direct request fails, this tab sends storage reads and uploads through the app instead.
const relayKey = "workspace:relay";
let relayMode: boolean | undefined;

function relaying() {
  relayMode ??= typeof sessionStorage !== "undefined" && sessionStorage.getItem(relayKey) === "1";
  return relayMode;
}

function startRelaying() {
  relayMode = true;
  try {
    sessionStorage.setItem(relayKey, "1");
  } catch {
    // Storage can be unavailable; relaying still applies for this page.
  }
}

/** `path` with `relay` set when this tab relays storage reads, for `<img>` and link sources. */
export function relayedPath(path: string) {
  if (!relaying()) return path;
  return `${path}${path.includes("?") ? "&" : "?"}relay=1`;
}

/** For `<img onError>`: switches the image to the relayed source once. Returns false if it already was. */
export function retryImageThroughRelay(image: HTMLImageElement) {
  if (image.src.includes("relay=1")) return false;
  startRelaying();
  const url = new URL(image.src);
  url.searchParams.set("relay", "1");
  image.src = url.toString();
  return true;
}

/**
 * Reads a signed R2 URL, falling back to `relayPath`, which streams the same object through the
 * app, when the browser can't reach R2.
 */
export async function fetchSigned(url: string, relayPath: string, signal?: AbortSignal) {
  if (!relaying()) {
    try {
      return await fetch(url, { signal });
    } catch (error) {
      if (signal?.aborted) throw signal.reason ?? error;
      startRelaying();
    }
  }
  return send(relayedPath(relayPath), { signal }, true);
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
export async function uploadAsset(itemId: string, sha256: string, blob: Blob) {
  const presign = await workspaceApi<PresignJson>("/api/admin/storage/presign", "POST", {
    itemId, purpose: "asset", sha256, contentType: blob.type, byteSize: blob.size,
  });
  if (!presign.exists) await putToR2(presign, blob, true);
}

async function putToR2({ objectKey, uploadUrl, headers }: PresignJson, blob: Blob, sharedObject = false) {
  if (!uploadUrl) throw new Error("The upload could not be started.");
  let response: Response | undefined;
  if (!relaying()) {
    try {
      response = await fetch(uploadUrl, { method: "PUT", headers, body: blob });
    } catch {
      startRelaying();
    }
  }
  // Uploads are create-only, so repeating one can't overwrite anything.
  response ??= await send("/api/admin/storage/relay", {
    method: "PUT", headers: { "Content-Type": headers?.["Content-Type"] ?? blob.type, "X-Object-Key": objectKey }, body: blob,
  }, true);
  // 412: a create-only upload of a shared object that another save stored first.
  if (response.ok || (sharedObject && response.status === 412)) return;
  const { error } = await response.json().catch(() => ({ error: undefined }));
  throw new WorkspaceApiError(error || "The upload failed. Check your connection and try again.", response.status);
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
