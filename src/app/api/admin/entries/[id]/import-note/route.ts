import { authorizeAdminWrite } from "@/lib/http/admin";
import { apiError, defineRoute, invalidRequest, readJson } from "@/lib/http/route";
import { supportsMedia } from "@/lib/article-media";
import { compileNoteForEntry } from "@/lib/note-publish";
import { entryRepository } from "@/repositories/entries";
import { importNoteRequest } from "@/validation/publish";

export const runtime = "nodejs";
type Context = RouteContext<"/api/admin/entries/[id]/import-note">;

/**
 * Compiles a note into Markdown for an existing entry and copies its figures into the entry's
 * media. The entry body is not changed: the editor shows the Markdown and the admin saves it.
 */
export const POST = defineRoute({
  schema: importNoteRequest,
  read: async (request, { params }: Context) => ({ ...(await params), body: await readJson(request) }),
  authorize: authorizeAdminWrite,
  invalid: invalidRequest,
  failureMessage: "The note could not be imported. Try again.",
}, async (_request, { id, body: { itemId } }) => {
  const entry = await entryRepository.findEditable(id);
  if (!entry || !supportsMedia(entry.kind)) return apiError("Save the article or note as a draft before importing a note.", 404);
  const compiled = await compileNoteForEntry(id, itemId);
  await entryRepository.linkSource(id, itemId);
  return Response.json(compiled, { headers: { "Cache-Control": "no-store" } });
});
