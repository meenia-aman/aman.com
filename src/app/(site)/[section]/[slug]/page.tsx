import { ArrowLeft, ArrowUpRight, CalendarDays, Clock3 } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { ArticleCover } from "@/components/article-cover";
import { ContentAnchor } from "@/components/content-anchor";
import { ShareArticle } from "@/components/share-article";
import { Tags, Stage, VideoAnalyzerPreview } from "@/components/entries";
import { PublicMarkdown } from "@/components/markdown";
import { TechnologyIcons } from "@/components/technology-icons";
import { mediaPath, mediaReferences } from "@/lib/article-media";
import { getCover, mediaSizes } from "@/lib/article-media-store";
import { getPublished, getPublishedEntry } from "@/lib/content";
import { categories, entryPath, formatDate } from "@/lib/content-model";
import { getWorkBySlug } from "@/lib/work";
import { isSection, sections, siteUrl } from "@/lib/site";

type Props = { params: Promise<{ section: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section, slug } = await params;
  const entry = isSection(section) ? await getPublishedEntry(section, slug) : undefined;
  if (!entry) return {};
  return {
    title: entry.title,
    description: entry.summary,
    alternates: { canonical: entryPath(entry), types: { "application/rss+xml": "/feed.xml" } },
    openGraph: { title: entry.title, description: entry.summary, type: entry.kind === "article" ? "article" : "website",
      ...(entry.coverMediaId ? { images: [mediaPath(entry.coverMediaId)] } : {}),
    },
  };
}

export default async function Detail({ params }: Props) {
  const { section, slug } = await params;
  if (section === "about") {
    const [education, work] = await Promise.all([getPublishedEntry("work", slug), getWorkBySlug(slug)]);
    if (education) permanentRedirect(entryPath(education));
    if (work) permanentRedirect(`/work/${work.slug}`);
    notFound();
  }
  if (!isSection(section)) notFound();
  const entry = await getPublishedEntry(section, slug);
  if (!entry) notFound();
  const isArticle = entry.kind === "article";
  const origin = siteUrl().origin;
  const longForm = entry.kind === "article" || entry.kind === "note" || entry.kind === "paper";
  const minutes = Math.max(1, Math.ceil(entry.body.trim().split(/\s+/).length / 230));
  const [relatedEntries, sizes, cover] = await Promise.all([
    longForm ? getPublished([entry.kind]) : [],
    mediaSizes(entry.id, mediaReferences(entry.body)),
    getCover(entry.id, entry.coverMediaId),
  ]);
  const related = relatedEntries.filter((item) => item.id !== entry.id && (
    (entry.articleCategory && item.articleCategory.toLowerCase() === entry.articleCategory.toLowerCase()) ||
    item.tags.some((tag) => entry.tags.includes(tag)) || item.technologies.some((tech) => entry.technologies.includes(tech))
  )).slice(0, 3);

  return (
    <article className={isArticle ? "detail article-detail" : "detail"}>
      {isArticle && <div className="reading-progress" aria-hidden />}
      <Link className="back-link" href={`/${section}`}><ArrowLeft size={16} aria-hidden />{sections[section].title}</Link>
      {isArticle && <ArticleCover cover={cover} />}
      <header className={isArticle ? "detail-heading article-heading reveal-in" : "detail-heading"}>
        <p className="eyebrow">{entry.articleCategory
          ? <Link href={`/writing?category=${encodeURIComponent(entry.articleCategory)}`}>{entry.articleCategory}</Link>
          : categories[entry.kind].label}</p>
        <h1>{entry.title}</h1>
        <p className="detail-summary">{entry.summary}</p>
        <div className="article-meta-row"><div className="detail-meta">
          {entry.contentDate && <time dateTime={entry.contentDate}>{isArticle && <CalendarDays size={15} aria-hidden />}{formatDate(entry.contentDate)}</time>}
          {longForm && <span>{isArticle && <Clock3 size={15} aria-hidden />}{minutes} min read</span>}
          {entry.period && <span>{entry.period}</span>}
          {entry.kind === "project" ? <Stage text={entry.label} /> : entry.label && <span>{entry.label}</span>}
        </div>{isArticle && <ShareArticle />}</div>
        {entry.kind === "project" ? <TechnologyIcons technologies={entry.tags} /> : <Tags tags={entry.tags} />}
        {entry.technologies.length > 0 && <div className="article-technologies">
          <span>Technologies</span>
          <ul>{entry.technologies.map((tech) => <li key={tech}><Link href={`/writing?tech=${encodeURIComponent(tech)}`}>{tech}</Link></li>)}</ul>
        </div>}
        {entry.links.length > 0 && <ul className="resource-links">
          {entry.links.map((link, index) => <li key={`${link.url}-${index}`}><ContentAnchor href={link.url} siteOrigin={origin}>{link.label}<ArrowUpRight size={15} aria-hidden /></ContentAnchor></li>)}
        </ul>}
      </header>
      {entry.kind === "project" && entry.slug === "video-analyzer" && (
        <figure className="article-figure project-preview">
          <VideoAnalyzerPreview />
          <figcaption>Illustrative preview of the review interface</figcaption>
        </figure>
      )}
      {entry.body && <PublicMarkdown source={entry.body} toc={longForm} sizes={sizes} />}
      {entry.takeaways.length > 0 && <section className="article-takeaways">
        <h2>What I learned</h2>
        <ul>{entry.takeaways.map((takeaway, index) => <li key={index}>{takeaway}</li>)}</ul>
      </section>}
      {related.length > 0 && <aside className="related"><h2>Related reading</h2>
        <ul>{related.map((item) => <li key={item.id}><Link href={entryPath(item)}>{item.title}</Link></li>)}</ul>
      </aside>}
    </article>
  );
}
