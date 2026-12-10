import { authorizeAdminWrite } from "@/lib/http/admin";
import { apiError, defineRoute } from "@/lib/http/route";
import { readMediaUpload } from "@/lib/media-request";
import { processMediaImage } from "@/lib/media-upload";
import { mediaRepository } from "@/repositories/media";
import { entryMediaParams } from "@/validation/media";

export const runtime = "nodejs";

export const POST = defineRoute({
  schema: entryMediaParams,
  read: (_request, { params }: RouteContext<"/api/admin/entry-media/[entryId]">) => params,
  authorize: authorizeAdminWrite,
  invalid: () => apiError("Entry not found.", 404),
  failureMessage: "The attachment could not be saved. Try again.",
}, async (request, { entryId }) => {
  const { imageFile, attachment } = await readMediaUpload(request);
  const image = imageFile ? await processMediaImage(imageFile, Boolean(attachment.scene)) : undefined;
  const result = await mediaRepository.upload(entryId, { ...attachment, image });

  switch (result.status) {
    case "unsupported-entry":
      return apiError("Save the article or note before attaching media.", 404);
    case "limit-reached":
      return apiError("This entry has 30 attachments. Remove an unused attachment to add another.", 409);
    case "missing-source":
      return apiError("The original image is no longer available.", 404);
    case "saved":
      return Response.json(result.asset, {
        status: 201,
        headers: { "Cache-Control": "no-store" },
      });
  }
});
