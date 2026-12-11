import { authorizeAdminRead } from "@/lib/http/admin";
import { defineRoute, emptyNotFound } from "@/lib/http/route";
import { assetKey } from "@/lib/storage/keys";
import { getObjectStream } from "@/lib/storage/r2";
import { assetUrls } from "@/lib/workspace-storage";
import { assetParams } from "@/validation/workspace";

/** Redirects to a signed URL for one workspace image, so `<img>` tags in notes never expire. `?relay` streams it instead. */
export const GET = defineRoute({
  schema: assetParams,
  read: (_request, { params }: RouteContext<"/api/admin/workspace/assets/[sha256]">) => params,
  authorize: authorizeAdminRead,
  invalid: emptyNotFound,
}, async (request, { sha256 }) => {
  if (new URL(request.url).searchParams.has("relay")) {
    const object = await getObjectStream(assetKey(sha256));
    if (!object) return emptyNotFound();
    // SVGs are served as images only; the sandbox stops one opened directly from running scripts.
    return new Response(object.body, { headers: {
      "Content-Type": object.contentType ?? "application/octet-stream", "Cache-Control": "private, max-age=240",
      "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'",
    } });
  }
  const { [sha256]: location } = await assetUrls([sha256]);
  return new Response(null, { status: 302, headers: { Location: location, "Cache-Control": "private, max-age=240" } });
});
