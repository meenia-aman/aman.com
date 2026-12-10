import { z } from "zod";
import { commaList, linkList, text } from "@/lib/editor-fields";
import { kinds, statuses, visuals } from "@/lib/content-model";
import { link, tags, slugSchema } from "./common";

export const entrySchema = z.object({
  kind: z.enum(kinds),
  slug: slugSchema,
  title: z.string().trim().min(1).max(120),
  summary: z.string().trim().min(1).max(320),
  body: z.string().max(180_000),
  status: z.enum(statuses),
  visual: z.enum(visuals),
  label: z.string().trim().max(48),
  period: z.string().trim().max(80),
  contentDate: z.iso.date().nullable(),
  tags,
  links: z.array(link).max(12),
  featured: z.boolean(),
  articleCategory: z.string().trim().max(60),
  technologies: tags,
  takeaways: z.array(z.string().trim().min(1).max(240)).max(10),
  coverMediaId: z.uuid().nullable(),
  sortOrder: z.coerce.number().int().min(0).max(9999),
}).superRefine((entry, ctx) => {
  if (entry.status === "published" && ["article", "note", "paper"].includes(entry.kind)) {
    if (!entry.body.trim()) ctx.addIssue({ code: "custom", path: ["body"], message: "Add Markdown before publishing." });
    if (!entry.contentDate) ctx.addIssue({ code: "custom", path: ["contentDate"], message: "Choose a publication date." });
  }
});

export function parseEntryForm(form: FormData) {
  const kind = text(form, "kind");
  const article = kind === "article";
  return entrySchema.safeParse({
    kind, slug: text(form, "slug"), title: text(form, "title"), summary: text(form, "summary"),
    body: text(form, "body"), status: text(form, "status"), visual: text(form, "visual") || "none",
    label: text(form, "label"), period: text(form, "period"), sortOrder: text(form, "sortOrder") || "100",
    contentDate: text(form, "contentDate") || null,
    articleCategory: article ? text(form, "articleCategory") : "",
    technologies: article ? commaList(text(form, "technologies")) : [],
    takeaways: article ? text(form, "takeaways").split(/\r?\n/).map((line) => line.trim()).filter(Boolean) : [],
    coverMediaId: article ? text(form, "coverMediaId") || null : null,
    tags: commaList(text(form, "tags")), links: linkList(text(form, "links")), featured: form.get("featured") === "on",
  });
}
