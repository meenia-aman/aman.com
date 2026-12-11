import { z } from "zod";
import { publishKinds } from "@/lib/publishing";
import { uuidSchema } from "./common";

/** POST /api/admin/workspace/items/[id]/publish */
export const publishNoteRequest = z.object({
  id: uuidSchema,
  body: z.object({ kind: z.enum(publishKinds) }).strict(),
});

/** POST /api/admin/entries/[id]/import-note */
export const importNoteRequest = z.object({
  id: uuidSchema,
  body: z.object({ itemId: uuidSchema }).strict(),
});
