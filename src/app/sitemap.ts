import type { MetadataRoute } from "next";
import { getPublished } from "@/lib/content";
import { entryPath } from "@/lib/content-model";
import { sections, siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteUrl();
  const entries = (await getPublished()).filter((entry) => entry.kind !== "contribution");
  return [
    ...["/", "/resume", ...Object.keys(sections).map((key) => `/${key}`)].map((path) => ({ url: new URL(path, origin).href })),
    ...entries.map((entry) => ({ url: new URL(entryPath(entry), origin).href })),
  ];
}
