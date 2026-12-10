import { authorizeAdminRead } from "@/lib/http/admin";
import { defineRoute, emptyNotFound } from "@/lib/http/route";
import { assetUrls } from "@/lib/workspace-storage";
import { assetParams } from "@/validation/workspace";

/** Redirects to a signed URL for one workspace image, so `<img>` tags in notes never expire. */
export const GET = defineRoute({
  schema: assetParams,
  read: (_request, { params }: RouteContext<"/api/admin/workspace/assets/[sha256]">) => params,
  authorize: authorizeAdminRead,
  invalid: emptyNotFound,
}, async (_request, { sha256 }) => {
  const { [sha256]: location } = await assetUrls([sha256]);
  return new Response(null, { status: 302, headers: { Location: location, "Cache-Control": "private, max-age=240" } });
});
