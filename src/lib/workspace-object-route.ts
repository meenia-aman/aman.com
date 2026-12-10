import "server-only";
import { authorizeAdminRead } from "./http/admin";
import { defineRoute, emptyNotFound } from "./http/route";
import { itemObjectUrl } from "./workspace-storage";
import { workspaceRepository } from "@/repositories/workspace";
import { workspaceIdParams } from "@/validation/workspace";

/** Redirects to a fresh signed R2 URL, so `<img>` and links never hold an expiring URL. `?download` forces a download. */
export function objectRedirect(field: "content" | "preview") {
  return defineRoute({
    schema: workspaceIdParams,
    read: (_request, { params }: { params: Promise<{ id: string }> }) => params,
    authorize: authorizeAdminRead,
    invalid: emptyNotFound,
  }, async (request, { id }) => {
    const item = await workspaceRepository.findItem(id);
    const download = new URL(request.url).searchParams.has("download");
    const location = item && await itemObjectUrl(item, field, download);
    if (!location) return emptyNotFound();
    return new Response(null, { status: 302, headers: { Location: location, "Cache-Control": "private, no-store" } });
  });
}
