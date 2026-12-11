import type { ArticleMedia } from "./article-media";
import type { Kind } from "./content-model";

/** Entry kinds a workspace note can become: a Blog article, or a Knowledge note or paper note. */
export const publishKinds = ["article", "note", "paper"] as const satisfies readonly Kind[];
export type PublishKind = (typeof publishKinds)[number];
export const publishKindLabels: Record<PublishKind, string> = { article: "Blog article", note: "Knowledge note", paper: "Paper note" };

/** Response of POST /api/admin/workspace/items/[id]/publish. */
export type PublishedNoteJson = { entryId: string; warnings: string[] };

/** Response of POST /api/admin/entries/[id]/import-note. */
export type CompiledNoteJson = {
  markdown: string;
  /** All of the entry's media, including figures copied from the note. */
  media: ArticleMedia[];
  /** What was left out, for the editor to show. */
  warnings: string[];
  note: { id: string; title: string; tags: string[]; summary: string };
};
