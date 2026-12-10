import { z } from "zod";
import { commaList, linkList, text } from "@/lib/editor-fields";
import { link, tags } from "./common";
import { safeUrl } from "./url";

export const profileSchema = z.object({
  name: z.string().trim().min(1).max(80),
  role: z.string().trim().min(1).max(100),
  intro: z.string().trim().min(1).max(320),
  location: z.string().trim().max(100),
  portrait: z.string().trim().max(2048).refine(
    (value) => !value || (safeUrl(value) && (value.startsWith("/") || value.startsWith("https://"))),
    "Use a local path or an HTTPS image URL.",
  ),
  bio: z.string().max(40_000),
  interests: tags,
  links: z.array(link).max(12),
});

export function parseProfileForm(form: FormData) {
  return profileSchema.safeParse({
    name: text(form, "name"), role: text(form, "role"), intro: text(form, "intro"),
    location: text(form, "location"), portrait: text(form, "portrait"), bio: text(form, "bio"),
    interests: commaList(text(form, "interests")), links: linkList(text(form, "links")),
  });
}
