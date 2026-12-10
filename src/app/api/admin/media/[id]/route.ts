import { after } from "next/server";
import { authorizeAdminRead, authorizeAdminWrite } from "@/lib/http/admin";
import { apiError, defineRoute, emptyNotFound } from "@/lib/http/route";
import { mediaRepository } from "@/repositories/media";
import { drainObjectDeletesQuietly } from "@/repositories/storage-cleanup";
import { mediaIdParams } from "@/validation/media";

const mediaRoute = {
  schema: mediaIdParams,
  read: (_request: Request, { params }: RouteContext<"/api/admin/media/[id]">) => params,
  invalid: emptyNotFound,
};

export const GET = defineRoute({
  ...mediaRoute,
  authorize: authorizeAdminRead,
}, async (_request, { id }) => {
  const scene = await mediaRepository.findScene(id);
  if (!scene) return emptyNotFound();
  return new Response(scene, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="diagram-${id}.excalidraw"`,
    },
  });
});

export const DELETE = defineRoute({
  ...mediaRoute,
  authorize: authorizeAdminWrite,
}, async (_request, { id }) => {
  const result = await mediaRepository.deleteIfUnused(id);
  if (result === "missing") return emptyNotFound();
  if (result === "in-use") {
    return apiError("Remove the cover or figure and save the entry before deleting its file.", 409);
  }
  after(drainObjectDeletesQuietly);
  return new Response(null, { status: 204 });
});
