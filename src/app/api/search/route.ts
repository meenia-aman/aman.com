import { getPublished } from "@/lib/content";
import { categories, entryPath } from "@/lib/content-model";
import { defineRoute } from "@/lib/http/route";
import { searchQuerySchema } from "@/validation/search";

export const GET = defineRoute({
  schema: searchQuerySchema,
  read: (request) => new URL(request.url).searchParams.get("q"),
}, async (_request, query) => {
  const words = query.split(/\s+/).filter(Boolean);
  const published = (await getPublished()).filter((entry) => entry.kind !== "contribution");
  const results = published.flatMap((entry) => {
    const title = entry.title.toLowerCase();
    const searchable = [title, entry.summary, entry.label, entry.tags.join(" "), entry.articleCategory, entry.technologies.join(" "), categories[entry.kind].label].join(" ").toLowerCase();
    if (!words.every((word) => searchable.includes(word))) return [];
    const score = query ? Number(title.startsWith(query)) * 3 + Number(title.includes(query)) : Number(entry.featured);
    return [{ score, title: entry.title, group: categories[entry.kind].label, href: entryPath(entry) }];
  }).sort((a, b) => b.score - a.score);

  return Response.json(results.slice(0, 12).map(({ title, group, href }) => ({ title, group, href })), {
    headers: { "Cache-Control": "no-store" },
  });
});
