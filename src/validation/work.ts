import { z } from "zod";
import { commaList, linkList, text } from "@/lib/editor-fields";
import { statuses } from "@/lib/content-model";
import { link, tags, slugSchema } from "./common";

export const workSchema = z.object({
  slug: slugSchema,
  employer: z.string().trim().min(1).max(120),
  role: z.string().trim().min(1).max(100),
  location: z.string().trim().max(100),
  period: z.string().trim().max(80),
  summary: z.string().trim().min(1).max(320),
  body: z.string().max(40_000),
  technologies: tags,
  links: z.array(link).max(12),
  status: z.enum(statuses),
  sortOrder: z.coerce.number().int().min(0).max(9999),
});

export function parseWorkForm(form: FormData) {
  return workSchema.safeParse({
    slug: text(form, "slug"), employer: text(form, "employer"), role: text(form, "role"),
    period: text(form, "period"), location: text(form, "location"), summary: text(form, "summary"),
    body: text(form, "body"), technologies: commaList(text(form, "technologies")), links: linkList(text(form, "links")),
    status: text(form, "status"), sortOrder: text(form, "sortOrder"),
  });
}
