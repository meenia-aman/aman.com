import { authorizeAdminRead } from "@/lib/http/admin";
import { defineRoute, emptyNotFound } from "@/lib/http/route";
import { workspaceRepository } from "@/repositories/workspace";
import { workspaceIdParams } from "@/validation/workspace";

export const GET = defineRoute({
  schema: workspaceIdParams,
  read: (_request, { params }: RouteContext<"/api/admin/workspace/items/[id]/backlinks">) => params,
  authorize: authorizeAdminRead,
  invalid: emptyNotFound,
}, async (_request, { id }) => Response.json(await workspaceRepository.backlinks(id), { headers: { "Cache-Control": "no-store" } }));
