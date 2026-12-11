import { authorizeAdminWrite } from "@/lib/http/admin";
import { defineRoute, invalidRequest, readJson } from "@/lib/http/route";
import { folderResponse } from "@/lib/workspace-responses";
import { workspaceRepository } from "@/repositories/workspace";
import { createFolderSchema } from "@/validation/workspace";

export const POST = defineRoute({
  schema: createFolderSchema,
  read: (request) => readJson(request),
  authorize: authorizeAdminWrite,
  invalid: invalidRequest,
}, async (_request, { name, parentId }) => {
  const result = await workspaceRepository.createFolder(name, parentId);
  return result.status === "saved" ? Response.json(result.folder, { status: 201, headers: { "Cache-Control": "no-store" } }) : folderResponse(result.status);
});
