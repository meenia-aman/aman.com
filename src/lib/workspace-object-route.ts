import "server-only";
import { authorizeAdminRead } from "./http/admin";
import { defineRoute, emptyNotFound } from "./http/route";
import { getObjectStream } from "./storage/r2";
import { itemObjectUrl, relayHeaders } from "./workspace-storage";
import { workspaceRepository } from "@/repositories/workspace";
import { workspaceIdParams } from "@/validation/workspace";

/**
 * Redirects to a fresh signed R2 URL, so `<img>` and links never hold an expiring URL. `?download`
 * forces a download. `?relay` streams the bytes through the app instead, for browsers that can't
 * reach R2 directly (a blocked network, an extension, or an origin missing from the bucket's CORS).
 */
export function objectRedirect(field: "content" | "preview") {
  return defineRoute({
    schema: workspaceIdParams,
    read: (_request, { params }: { params: Promise<{ id: string }> }) => params,
    authorize: authorizeAdminRead,
    invalid: emptyNotFound,
  }, async (request, { id }) => {
    const item = await workspaceRepository.findItem(id);
    const { searchParams } = new URL(request.url);
    const download = searchParams.has("download");
    if (searchParams.has("relay")) {
      const key = field === "content" ? item?.contentKey : item?.previewKey;
      const object = item && key ? await getObjectStream(key) : null;
      if (!item || !object) return emptyNotFound();
      return new Response(object.body, { headers: {
        ...relayHeaders(item, field, download), "Content-Type": object.contentType ?? item.mimeType ?? "application/octet-stream",
        ...(object.byteSize === undefined ? {} : { "Content-Length": String(object.byteSize) }),
      } });
    }
    const location = item && await itemObjectUrl(item, field, download);
    if (!location) return emptyNotFound();
    return new Response(null, { status: 302, headers: { Location: location, "Cache-Control": "private, no-store" } });
  });
}
