import { ArrowRight, ArrowUpRight, BookOpen, Braces, Code2, Layers3, Maximize2, MessageSquare, Terminal, Waypoints } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { entryPath, formatDate } from "@/lib/content-model";
import type { EntrySummary } from "@/lib/queries";
import { siteUrl } from "@/lib/site";
import { Stage, Tags } from "./entry-meta";
import { ProjectMobileShowcase, type ProjectPeekItem } from "./project-mobile-showcase";

export { Stage, Tags };

const projectIcons = { code: Code2, webhook: Waypoints, messages: MessageSquare, terminal: Terminal, layers: Layers3, none: Braces };
const videoAnalyzerImage = { src: "/video-analyzer-preview.webp", width: 1672, height: 941 };
const projectPreviews = new Map([
  ["webhook-platform", { src: "/webhook-platform-preview.webp", width: 480, height: 270 }],
  ["video-analyzer", videoAnalyzerImage],
  ["logiclab", { src: "/logiclab-preview.webp", width: 480, height: 288 }],
  ["chatsphere", { src: "/chatsphere-preview.webp", width: 480, height: 288 }],
  ["engineering-portfolio", { src: "/previous-portfolio.webp", width: 1100, height: 668 }],
  ["lld-java", { src: "/lld-java-preview.webp", width: 480, height: 270 }],
  ["bookify", { src: "/bookify-preview.webp", width: 480, height: 273 }],
]);

export function TextLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="text-link">{children}<ArrowRight size={16} aria-hidden /></Link>;
}

export function VideoAnalyzerPreview() {
  return (
    <Image
      {...videoAnalyzerImage}
      alt="Video Analyzer concept showing a paused coding tutorial beside a timestamped coaching suggestion."
      loading="eager"
      unoptimized
    />
  );
}

function ProjectCard({ entry, peek = false }: { entry: EntrySummary; peek?: boolean }) {
  const href = entryPath(entry);
  const preview = projectPreviews.get(entry.slug);
  const Icon = projectIcons[entry.visual];
  return (
    <article className="project-preview-card">
      {peek && preview && (
        <div className="project-peek" aria-hidden>
          <Image {...preview} alt="" unoptimized />
          <span className="project-peek-copy">
            {entry.label && <span className="project-peek-stage"><Stage text={entry.label} /></span>}
            <strong className="project-peek-title">{entry.title}</strong>
            <span className="project-peek-summary">{entry.summary}</span>
            <span className="project-peek-footer">
              <span>{entry.period || "Project case study"}</span>
              <span className="project-peek-cta">Open case study <ArrowUpRight size={15} /></span>
            </span>
          </span>
        </div>
      )}
      {peek && (
        <button
          type="button"
          className="project-quick-peek-btn"
          data-quick-peek={entry.slug}
          aria-label={`Quick peek ${entry.title}`}
        >
          <Maximize2 size={13} aria-hidden />
          <span>Quick peek</span>
        </button>
      )}
      <div className="project-thumbnail" aria-hidden>
        {preview ? <Image {...preview} alt="" unoptimized /> : <Icon strokeWidth={1.5} />}
      </div>
      <div className="project-preview-copy">
        <Stage text={entry.label} />
        <h3><Link className="card-link" href={href}>{entry.title}</Link></h3>
        <p>{entry.summary}</p>
        <Tags tags={entry.tags} />
        <TextLink href={href}>View project<span className="sr-only"> {entry.title}</span></TextLink>
      </div>
    </article>
  );
}

export function ProjectCards({ entries, peek = false }: { entries: EntrySummary[]; peek?: boolean }) {
  const cards = entries.map((entry) => <ProjectCard key={entry.id} entry={entry} peek={peek} />);
  if (!peek) {
    return <div className="project-cards">{cards}</div>;
  }

  const items: ProjectPeekItem[] = entries.map((entry) => ({
    id: entry.id,
    slug: entry.slug,
    href: entryPath(entry),
    title: entry.title,
    summary: entry.summary,
    label: entry.label,
    period: entry.period,
    tags: entry.tags,
    links: entry.links,
    preview: projectPreviews.get(entry.slug),
  }));

  return (
    <ProjectMobileShowcase items={items} siteOrigin={siteUrl().origin}>
      {cards}
    </ProjectMobileShowcase>
  );
}

export function EntryList({ entries, dated = false }: { entries: EntrySummary[]; dated?: boolean }) {
  return (
    <ul className="entry-list">
      {entries.map((entry) => (
        <li key={entry.id}>
          <Link href={entryPath(entry)} className="entry-row">
            <div>
              {entry.articleCategory && <span className="entry-category">{entry.articleCategory}</span>}
              <h3>{entry.title}</h3>
              <p>{entry.summary}</p>
            </div>
            {dated && entry.contentDate ? <time dateTime={entry.contentDate}>{formatDate(entry.contentDate, true)}</time> : null}
            <ArrowUpRight size={16} aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function KnowledgeCard({ entry }: { entry: EntrySummary }) {
  return (
    <article className="knowledge-card">
      <BookOpen size={20} aria-hidden />
      <div><h3><Link className="card-link" href={entryPath(entry)}>{entry.title}</Link></h3><p>{entry.summary}</p></div>
      <ArrowUpRight size={16} aria-hidden />
    </article>
  );
}
