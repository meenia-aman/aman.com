import { after } from "next/server";
import { authorizeAdminWrite } from "@/lib/http/admin";
import { defineRoute, invalidRequest, readJson } from "@/lib/http/route";
import { createEntryFromNote } from "@/lib/note-publish";
import type { PublishedNoteJson } from "@/lib/publishing";
import { drainObjectDeletesQuietly } from "@/repositories/storage-cleanup";
import { publishNoteRequest } from "@/validation/publish";

export const runtime = "nodejs";
type Context = RouteContext<"/api/admin/workspace/items/[id]/publish">;

/** Creates a draft Blog or Knowledge entry from a note. Publishing stays a separate step in the entry editor. */
export const POST = defineRoute({
  schema: publishNoteRequest,
  read: async (request, { params }: Context) => ({ ...(await params), body: await readJson(request) }),
  authorize: authorizeAdminWrite,
  invalid: invalidRequest,
  failureMessage: "The note could not be copied into a draft. Try again.",
}, async (_request, { id, body: { kind } }) => {
  try {
    const result: PublishedNoteJson = await createEntryFromNote(id, kind);
    return Response.json(result, { status: 201, headers: { "Cache-Control": "no-store" } });
  } finally {
    // A failed import deletes its draft, which queues the media it copied.
    after(drainObjectDeletesQuietly);
  }
});
