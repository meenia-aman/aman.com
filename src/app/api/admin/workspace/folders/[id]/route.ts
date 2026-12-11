import { after } from "next/server";
import { authorizeAdminWrite } from "@/lib/http/admin";
import { apiError, defineRoute, emptyNotFound, invalidRequest, readJson } from "@/lib/http/route";
import { folderResponse } from "@/lib/workspace-responses";
import { drainObjectDeletesQuietly } from "@/repositories/storage-cleanup";
import { workspaceRepository } from "@/repositories/workspace";
import { folderPatchRequest, workspaceIdParams } from "@/validation/workspace";

type Context = RouteContext<"/api/admin/workspace/folders/[id]">;

export const PATCH = defineRoute({
  schema: folderPatchRequest,
  read: async (request, { params }: Context) => ({ params: await params, body: await readJson(request) }),
  authorize: authorizeAdminWrite,
  invalid: invalidRequest,
}, async (_request, { params: { id }, body }) => {
  const result = await workspaceRepository.updateFolder(id, body);
  return result.status === "saved" ? Response.json(result.folder, { headers: { "Cache-Control": "no-store" } }) : folderResponse(result.status);
});

/** Permanently deletes an archived folder and everything in it. */
export const DELETE = defineRoute({
  schema: workspaceIdParams,
  read: (_request, { params }: Context) => params,
  authorize: authorizeAdminWrite,
  invalid: emptyNotFound,
}, async (_request, { id }) => {
  const result = await workspaceRepository.purgeFolder(id);
  if (result === "missing") return emptyNotFound();
  if (result === "not-archived") return apiError("Move the folder to the trash before deleting it permanently.", 409);
  after(drainObjectDeletesQuietly);
  return new Response(null, { status: 204 });
});
