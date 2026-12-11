import { authorizeAdminRead } from "@/lib/http/admin";
import { defineRoute } from "@/lib/http/route";
import { workspaceRepository } from "@/repositories/workspace";
import { emptyRequest } from "@/validation/workspace";

export const GET = defineRoute({
  schema: emptyRequest,
  read: () => ({}),
  authorize: authorizeAdminRead,
}, async () => Response.json(await workspaceRepository.trash(), { headers: { "Cache-Control": "no-store" } }));
