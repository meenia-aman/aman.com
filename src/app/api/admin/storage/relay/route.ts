import { createHash } from "node:crypto";
import { after } from "next/server";
import { authorizeAdminWrite } from "@/lib/http/admin";
import { apiError, defineRoute, HttpError } from "@/lib/http/route";
import { headObject, putObjectIfAbsent } from "@/lib/storage/r2";
import { relayRule } from "@/lib/workspace-storage";
import { drainObjectDeletesQuietly, pendingObjectKeys } from "@/repositories/storage-cleanup";
import { relayRequest } from "@/validation/workspace";

export const runtime = "nodejs";


async function readBody(request: Request, maxBytes: number) {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new HttpError("The upload is too large.", 413);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/**
 * Uploads a presigned object through the app, for browsers that can't reach R2 directly. It
 * accepts only keys presigned in the last day and not yet committed, applies the same type and
 * size limits as the presigned URL, never overwrites, and checks image hashes. The commit step
 * still verifies the object as usual.
 */
export const PUT = defineRoute({
  schema: relayRequest,
  read: (request) => ({
    key: request.headers.get("x-object-key"),
    contentType: request.headers.get("content-type")?.split(";")[0] ?? "",
    byteSize: request.headers.get("content-length"),
  }),
  authorize: authorizeAdminWrite,
  invalid: () => apiError("Invalid upload.", 400),
  failureMessage: "The upload failed. Try again.",
}, async (request, { key, contentType, byteSize }) => {
  const rule = relayRule(key);
  if (!rule || !(await pendingObjectKeys([key])).has(key)) return apiError("This upload expired. Save again.", 409);
  if (rule.types && !rule.types.includes(contentType)) return apiError("This file type isn't allowed here.", 415);
  if (byteSize > rule.maxBytes) return apiError("The upload is too large.", 413);
  const body = await readBody(request, Math.min(rule.maxBytes, byteSize));
  if (body.byteLength !== byteSize) return apiError("The upload was incomplete. Try again.", 400);
  if (rule.sha256 && createHash("sha256").update(body).digest("hex") !== rule.sha256) return apiError("The image doesn't match its hash.", 400);
  after(drainObjectDeletesQuietly);
  if (await putObjectIfAbsent(key, body, contentType)) return new Response(null, { status: 201 });
  // Shared images may already exist; anything else must be a new key.
  return rule.sha256 && await headObject(key) ? new Response(null, { status: 200 }) : apiError("This upload already exists.", 412);
});
