import { after } from "next/server";
import { authorizeAdminWrite } from "@/lib/http/admin";
import { apiError, defineRoute, emptyNotFound, invalidRequest, readJson } from "@/lib/http/route";
import { assetKey } from "@/lib/storage/keys";
import { headObject, presignedPutHeaders, presignPut } from "@/lib/storage/r2";
import { pendingUploadTtlMs, uploadPurposes } from "@/lib/workspace";
import { newUploadKey } from "@/lib/workspace-storage";
import { drainObjectDeletesQuietly, registerPendingUpload } from "@/repositories/storage-cleanup";
import { workspaceRepository } from "@/repositories/workspace";
import { presignSchema } from "@/validation/workspace";

const uploadTtlSeconds = 120;

/**
 * Signs a create-only direct browser upload to R2 for one workspace item. The URL accepts exactly
 * `byteSize` bytes of `contentType`, sent with the returned `headers`. Commit the returned `objectKey` with
 * PATCH /api/admin/workspace/items/[id]; uncommitted uploads are deleted after a day.
 *
 * `asset` uploads (canvas and note images) are keyed by SHA-256 and shared. If the image is already stored,
 * the response has `exists: true` and no upload URL.
 */
export const POST = defineRoute({
  schema: presignSchema,
  read: (request) => readJson(request),
  authorize: authorizeAdminWrite,
  invalid: invalidRequest,
}, async (_request, input) => {
  const { itemId, purpose, contentType, byteSize } = input;
  const item = await workspaceRepository.findItem(itemId);
  if (!item || item.archivedAt) return emptyNotFound();
  const kinds: string[] = input.purpose === "asset" ? ["canvas", "note"] : [uploadPurposes[input.purpose].kind];
  if (!kinds.includes(item.kind)) return apiError(`A ${purpose} upload needs a ${kinds.join(" or ")} item.`, 400);

  let objectKey: string;
  if (input.purpose === "asset") {
    objectKey = assetKey(input.sha256);
    // Verified before, or uploaded by another save that hasn't committed yet (its pending row already
    // exists). Never queue a verified image: nothing would claim it, so cleanup would delete it.
    if ((await workspaceRepository.knownAssets([input.sha256])).size || await headObject(objectKey)) {
      return Response.json({ objectKey, exists: true }, { headers: { "Cache-Control": "no-store" } });
    }
  } else {
    objectKey = newUploadKey(item.kind, item.id, uploadPurposes[input.purpose].field);
  }
  await registerPendingUpload(objectKey, pendingUploadTtlMs);
  const uploadUrl = await presignPut(objectKey, contentType, uploadTtlSeconds, byteSize);
  after(drainObjectDeletesQuietly);
  return Response.json({
    objectKey, uploadUrl, method: "PUT", headers: presignedPutHeaders(contentType), expiresIn: uploadTtlSeconds,
  }, { headers: { "Cache-Control": "no-store" } });
});
