import { isAdmin } from "@/auth";
import { mediaReferences } from "@/lib/article-media";
import { defineRoute, emptyNotFound } from "@/lib/http/route";
import { mediaRepository } from "@/repositories/media";
import { mediaIdParams } from "@/validation/media";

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
  return new Response(new Uint8Array(asset.image), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "image/webp",
    },
  });
});
