import { getProfile, getPublished } from "@/lib/content";
import { entryPath } from "@/lib/content-model";
import { siteUrl } from "@/lib/site";

const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
const escapeXml = (value: string) => value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "").replace(/[&<>"']/g, (match) => entities[match]);

export async function GET() {
  const [profile, entries] = await Promise.all([getProfile(), getPublished(["article", "note", "paper"])]);
  const origin = siteUrl();
  const feed = new URL("/feed.xml", origin).href;
  const items = entries.slice(0, 40).map((entry) => {
    const url = escapeXml(new URL(entryPath(entry), origin).href);
    const date = entry.contentDate ? `<pubDate>${new Date(entry.contentDate).toUTCString()}</pubDate>` : "";
    return `<item><title>${escapeXml(entry.title)}</title><link>${url}</link><guid>${url}</guid><description>${escapeXml(entry.summary)}</description>${date}</item>`;
  });
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>${escapeXml(profile.name)} — Writing and notes</title><link>${escapeXml(origin.href)}</link><description>${escapeXml(profile.intro)}</description>
<atom:link href="${escapeXml(feed)}" rel="self" type="application/rss+xml" />
${items.join("\n")}
</channel></rss>`, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
