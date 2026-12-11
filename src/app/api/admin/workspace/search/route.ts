import { authorizeAdminRead } from "@/lib/http/admin";
import { defineRoute } from "@/lib/http/route";
import { workspaceRepository } from "@/repositories/workspace";
import { workspaceSearchSchema } from "@/validation/workspace";

export const GET = defineRoute({
  schema: workspaceSearchSchema,
  read: (request) => new URL(request.url).searchParams.get("q"),
  authorize: authorizeAdminRead,
}, async (_request, query) => Response.json(await workspaceRepository.search(query), { headers: { "Cache-Control": "no-store" } }));
