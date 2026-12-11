import { authorizeAdminWrite } from "@/lib/http/admin";
import { defineRoute, invalidRequest, readJson } from "@/lib/http/route";
import { assetUrls } from "@/lib/workspace-storage";
import { assetUrlsSchema } from "@/validation/workspace";

/** Signed read URLs for canvas images. POST because a canvas can reference up to 200 hashes. */
export const POST = defineRoute({
  schema: assetUrlsSchema,
  read: (request) => readJson(request),
  authorize: authorizeAdminWrite,
  invalid: invalidRequest,
}, async (_request, { hashes }) => Response.json(await assetUrls(hashes), { headers: { "Cache-Control": "no-store" } }));
