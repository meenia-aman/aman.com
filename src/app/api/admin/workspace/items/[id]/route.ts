import { after } from "next/server";
import { authorizeAdminRead, authorizeAdminWrite } from "@/lib/http/admin";
import { apiError, defineRoute, emptyNotFound, HttpError, invalidRequest, readJson } from "@/lib/http/route";
import { itemResponse } from "@/lib/workspace-responses";
import { analyzeNoteUpload, itemForClient, itemMetadata, verifyAssets, verifyUpload } from "@/lib/workspace-storage";
import { drainObjectDeletesQuietly } from "@/repositories/storage-cleanup";
import { workspaceRepository, type ItemPatch } from "@/repositories/workspace";
import { itemPatchRequest, purgeItemSchema, workspaceIdParams } from "@/validation/workspace";

type Context = RouteContext<"/api/admin/workspace/items/[id]">;
const noStore = { "Cache-Control": "no-store" };

/** Item metadata with short-lived signed URLs for its content and preview. */
export const GET = defineRoute({
  schema: workspaceIdParams,
  read: (_request, { params }: Context) => params,
  authorize: authorizeAdminRead,
  invalid: emptyNotFound,
}, async (_request, { id }) => {
  const item = await workspaceRepository.findItem(id);
  if (!item) return emptyNotFound();
  return Response.json(await itemForClient(item), { headers: noStore });
});

/**
 * Updates metadata, moves, archives, or restores an item, and commits uploads made with
 * POST /api/admin/storage/presign. `version` must match the stored version.
 */
export const PATCH = defineRoute({
  schema: itemPatchRequest,
  read: async (request, { params }: Context) => ({ params: await params, body: await readJson(request, 512 * 1024) }),
  authorize: authorizeAdminWrite,
  invalid: invalidRequest,
  failureMessage: "The item could not be saved. Try again.",
}, async (_request, { params: { id }, body: { version, content, previewKey, ...patch } }) => {
  const item = await workspaceRepository.findItem(id);
  if (!item) return emptyNotFound();
  if (patch.fileName !== undefined && item.kind !== "file") throw new HttpError("Only files have a file name.", 400);
  if (previewKey !== undefined && item.kind !== "canvas") throw new HttpError("Only canvases have a preview.", 400);

  const uploads: Pick<ItemPatch, "content" | "preview"> = {};
  if (content) {
    const upload = content.key === item.contentKey
      ? { key: content.key, byteSize: item.byteSize, contentType: item.mimeType ?? "application/octet-stream" }
      : await verifyUpload(item, "content", content.key);
    if (item.kind === "note") {
      // Notes are indexed from what was stored, never from what the client claims.
      const derived = await analyzeNoteUpload(upload.key);
      uploads.content = { ...upload, searchText: derived.searchText, refs: derived.refs, newAssets: await verifyAssets(derived.assets) };
    } else {
      if (content.assets.length && item.kind !== "canvas") throw new HttpError("Only canvases and notes have images.", 400);
      uploads.content = { ...upload, searchText: content.searchText, refs: content.refs, newAssets: await verifyAssets(content.assets) };
    }
  }
  if (previewKey !== undefined && previewKey !== item.previewKey) {
    uploads.preview = previewKey === null ? null : await verifyUpload(item, "preview", previewKey);
  }

  const result = await workspaceRepository.updateItem(id, version, { ...patch, ...uploads });
  after(drainObjectDeletesQuietly);
  if (result.status !== "saved") return itemResponse(result.status);
  return Response.json(itemMetadata(result.item), { headers: noStore });
});

/** Permanently deletes an item from the trash. Pass the current version as `?version=`. */
export const DELETE = defineRoute({
  schema: purgeItemSchema,
  read: async (request, { params }: Context) => ({ ...(await params), version: new URL(request.url).searchParams.get("version") }),
  authorize: authorizeAdminWrite,
  invalid: invalidRequest,
}, async (_request, { id, version }) => {
  const result = await workspaceRepository.purgeItem(id, version);
  if (result === "missing") return emptyNotFound();
  if (result === "conflict") return itemResponse("conflict");
  if (result === "not-archived") return apiError("Move the item to the trash before deleting it permanently.", 409);
  after(drainObjectDeletesQuietly);
  return new Response(null, { status: 204 });
});
