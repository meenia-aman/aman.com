import { authorizeAdminWrite } from "@/lib/http/admin";
import { defineRoute, invalidRequest, readJson } from "@/lib/http/route";
import { itemResponse } from "@/lib/workspace-responses";
import { itemMetadata } from "@/lib/workspace-storage";
import { workspaceRepository } from "@/repositories/workspace";
import { createItemSchema } from "@/validation/workspace";

export const POST = defineRoute({
  schema: createItemSchema,
  read: (request) => readJson(request),
  authorize: authorizeAdminWrite,
  invalid: invalidRequest,
}, async (_request, input) => {
  const result = await workspaceRepository.createItem(input);
  if (result.status !== "saved") return itemResponse(result.status);
  return Response.json(itemMetadata(result.item), { status: 201, headers: { "Cache-Control": "no-store" } });
});
