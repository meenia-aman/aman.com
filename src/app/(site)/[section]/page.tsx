import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Rss, Search } from "lucide-react";
import { EntryList, ProjectCards, RepositoryCard } from "@/components/entries";
import { getPublished } from "@/lib/content";
import { contentPathMatches } from "@/lib/queries";
import { isSection, sections, type Section } from "@/lib/site";
import { Button } from "@/components/ui/button";

type Props = { params: Promise<{ section: string }>; searchParams: Promise<{ q?: string | string[]; tag?: string | string[]; type?: string | string[]; category?: string | string[]; tech?: string | string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section } = await params;
  if (!isSection(section)) return {};
  const { title, description } = sections[section];
  return { title, description, alternates: { canonical: `/${section}`, types: { "application/rss+xml": "/feed.xml" } }, openGraph: { title, description } };
}

function PageHeading({ section }: { section: Section }) {
  const { title, description } = sections[section];
  return (
    <header className="page-heading">
      <h1>{title}</h1>
      <p>{description}</p>
    </header>
  );
}

async function OpenSource() {
  const entries = await getPublished(["project", "contribution"]);
  const contributions = entries.filter((entry) => entry.kind === "contribution");
  const repositories = entries.filter((entry) => entry.kind === "project" && entry.links.some((link) => {
    try { return new URL(link.url).hostname === "github.com"; } catch { return false; }
  }));
  return (
    <>
      <PageHeading section="open-source" />
      <section className="listing-section"><h2>Public repositories</h2>
        {repositories.length ? <div className="project-grid">{repositories.map((entry) => <RepositoryCard key={entry.id} entry={entry} />)}</div> : <p className="muted">No repositories listed.</p>}
      </section>
      <section className="listing-section"><h2>Contributions</h2>
        {contributions.length ? <EntryList entries={contributions} dated /> : <p className="muted">No contributions listed.</p>}
      </section>
    </>
  );
}

export default async function SectionPage({ params, searchParams }: Props) {
  const [{ section }, search] = await Promise.all([params, searchParams]);
  if (!isSection(section)) notFound();
  if (section === "open-source") return <OpenSource />;

  const entries = await getPublished(contentPathMatches(section));
  const query = typeof search.q === "string" ? search.q.trim().slice(0, 100) : "";
  const tag = typeof search.tag === "string" ? search.tag.slice(0, 48) : "";
  const type = section === "knowledge" && (search.type === "note" || search.type === "paper") ? search.type : "";
  const tags = [...new Map(entries.flatMap((entry) => entry.tags.map((value) => [value.toLowerCase(), value] as const))).values()].sort();
  const blog = section === "writing";
  const category = blog && typeof search.category === "string" ? search.category.slice(0, 60) : "";
  const tech = blog && typeof search.tech === "string" ? search.tech.slice(0, 48) : "";
  const distinct = (values: string[]) => [...new Map(values.filter(Boolean).map((value) => [value.toLowerCase(), value] as const)).values()].sort();
  const blogCategories = blog ? distinct(entries.map((entry) => entry.articleCategory)) : [];
  const technologies = blog ? distinct(entries.flatMap((entry) => entry.technologies)) : [];
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = entries.filter((entry) => (
    (!tag || entry.tags.some((value) => value.toLowerCase() === tag.toLowerCase())) && (!type || entry.kind === type) &&
    (!category || entry.articleCategory.toLowerCase() === category.toLowerCase()) &&
    (!tech || entry.technologies.some((value) => value.toLowerCase() === tech.toLowerCase())) &&
    words.every((word) => [entry.title, entry.summary, entry.articleCategory, ...entry.tags, ...entry.technologies].join(" ").toLowerCase().includes(word))
  ));

  return (
    <>
      <PageHeading section={section} />
      <form className="filters" action={`/${section}`} method="get">
        <label className="filter-query"><Search size={17} aria-hidden /><input type="search" name="q" aria-label="Search this section" placeholder={`Search ${sections[section].title.toLowerCase()}`} defaultValue={query} maxLength={100} /></label>
        <select name="tag" aria-label="Filter by topic" defaultValue={tag}><option value="">All topics</option>{tags.map((value) => <option key={value}>{value}</option>)}</select>
        {section === "knowledge" && <select name="type" aria-label="Filter by entry type" defaultValue={type}><option value="">All types</option><option value="note">Notes</option><option value="paper">Paper notes</option></select>}
        {blogCategories.length > 0 && <select name="category" aria-label="Filter by category" defaultValue={blogCategories.find((value) => value.toLowerCase() === category.toLowerCase()) ?? ""}><option value="">All categories</option>{blogCategories.map((value) => <option key={value}>{value}</option>)}</select>}
        {technologies.length > 0 && <select name="tech" aria-label="Filter by technology" defaultValue={technologies.find((value) => value.toLowerCase() === tech.toLowerCase()) ?? ""}><option value="">All technologies</option>{technologies.map((value) => <option key={value}>{value}</option>)}</select>}
        <Button type="submit">Filter</Button>
        {(query || tag || type || category || tech) && <Link className="text-link" href={`/${section}`}>Clear filters</Link>}
        {section === "writing" && <a className="text-link filter-rss" href="/feed.xml"><Rss size={16} aria-hidden /> RSS</a>}
      </form>
      {!filtered.length ? <p className="empty-state">{entries.length || query || tag || type || category || tech ? "No entries match these filters." : "No entries published yet."}</p>
        : section === "projects" ? <ProjectCards entries={filtered} />
        : <EntryList entries={filtered} dated />}
    </>
  );
}
