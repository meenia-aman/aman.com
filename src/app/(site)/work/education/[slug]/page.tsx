import { ArrowLeft, ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ContentAnchor } from "@/components/content-anchor";
import { PublicMarkdown } from "@/components/markdown";
import { getPublishedEntry } from "@/lib/content";
import { entryPath } from "@/lib/content-model";
import { siteUrl } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const entry = await getPublishedEntry("work", slug);
  return entry?.kind === "education" ? {
    title: entry.title, description: entry.summary, alternates: { canonical: entryPath(entry) },
  } : {};
}

export default async function EducationDetail({ params }: Props) {
  const { slug } = await params;
  const entry = await getPublishedEntry("work", slug);
  if (entry?.kind !== "education") notFound();
  const origin = siteUrl().origin;

  return (
    <article className="detail">
      <Link href="/work" className="back-link"><ArrowLeft size={16} aria-hidden />Work</Link>
      <header className="detail-heading">
        <h1>{entry.title}</h1>
        {entry.label && <p className="detail-summary">{entry.label}</p>}
        {entry.period && <p className="detail-meta">{entry.period}</p>}
        {entry.links.length > 0 && <ul className="resource-links">
          {entry.links.map(({ label, url }) => <li key={`${label}-${url}`}>
            <ContentAnchor href={url} siteOrigin={origin}>{label}<ArrowUpRight size={15} aria-hidden /></ContentAnchor>
          </li>)}
        </ul>}
      </header>
      <ul className="experience-summary"><li>{entry.summary}</li></ul>
      {entry.body && <PublicMarkdown source={entry.body} />}
    </article>
  );
}
