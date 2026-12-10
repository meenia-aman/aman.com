import { isAdmin } from "@/auth";
import { mediaReferences } from "@/lib/article-media";
import { defineRoute, emptyNotFound } from "@/lib/http/route";
import { mediaImageType } from "@/lib/storage/keys";
import { presignGet } from "@/lib/storage/r2";
import { mediaRepository } from "@/repositories/media";
import { mediaIdParams } from "@/validation/media";

// Published figures reuse one signed URL per window so browsers can cache the image.
const publishedWindowMs = 30 * 60 * 1000;

export const GET = defineRoute({
  schema: mediaIdParams,
  read: (_request, { params }: RouteContext<"/media/[id]">) => params,
  invalid: emptyNotFound,
}, async (_request, { id }) => {
  if (!process.env.DATABASE_URL) return emptyNotFound();
  const asset = await mediaRepository.findImage(id);
  if (!asset) return emptyNotFound();

  const key = id.toLowerCase();
  const visible = asset.entryStatus === "published" && (asset.coverMediaId === key || mediaReferences(asset.entryBody).includes(key));
  if (!visible && !(await isAdmin())) return emptyNotFound();

  if (asset.imageKey) {
    const location = visible
      ? await presignGet(asset.imageKey, 2 * publishedWindowMs / 1000, {
        signingDate: new Date(Math.floor(Date.now() / publishedWindowMs) * publishedWindowMs),
        cacheControl: "private, max-age=1800",
      })
      : await presignGet(asset.imageKey, 120, { cacheControl: "private, no-store" });
    return new Response(null, {
      status: 302,
      headers: {
        Location: location,
        "Cache-Control": visible ? "private, max-age=300" : "private, no-store",
      },
    });
  }

  if (!asset.image) return emptyNotFound();
  return new Response(new Uint8Array(asset.image), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": mediaImageType,
    },
  });
});
