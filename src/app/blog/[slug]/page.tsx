import { notFound, permanentRedirect } from "next/navigation";

import { getPublishedEntry } from "@/lib/content";

const legacySlugs = new Map([
  ["load-balancing-with-nginx", "nginx-as-a-load-balancer"],
  ["how-to-deploy-personal-project-on-aws", "deploying-personal-projects-on-aws"],
  ["nginx-and-ssl", "nginx-and-ssl"],
  ["wezterm", "wezterm"],
]);

export default async function LegacyArticle({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const target = legacySlugs.get(slug.toLowerCase()) ?? (await getPublishedEntry("writing", slug))?.slug;
  if (!target) notFound();
  permanentRedirect(`/writing/${target}`);
}
