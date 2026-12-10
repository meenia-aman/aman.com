import { ArrowLeft, ArrowUpRight, MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ContentAnchor } from "@/components/content-anchor";
import { PublicMarkdown } from "@/components/markdown";
import { TechnologyIcons } from "@/components/technology-icons";
import { siteUrl } from "@/lib/site";
import { getWorkBySlug } from "@/lib/work";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const work = await getWorkBySlug(slug);
  return work ? { title: `${work.role} at ${work.employer}`, description: work.summary, alternates: { canonical: `/work/${slug}` } } : {};
}

export default async function WorkDetail({ params }: Props) {
  const { slug } = await params;
  const work = await getWorkBySlug(slug);
  if (!work) notFound();
  const origin = siteUrl().origin;
  return (
    <article className="detail work-detail">
      <Link href="/work" className="back-link"><ArrowLeft size={16} aria-hidden />Work</Link>
      <header className="detail-heading reveal-in">
        <p className="eyebrow">{work.employer}</p>
        <h1>{work.role}</h1>
        <div className="detail-meta">
          {work.period && <span>{work.period}</span>}
          {work.location && <span className="work-location"><MapPin size={14} aria-hidden />{work.location}</span>}
        </div>
        <TechnologyIcons technologies={work.technologies} />
        {work.links.length > 0 && <ul className="resource-links">{work.links.map((link) => (
          <li key={`${link.label}-${link.url}`}><ContentAnchor href={link.url} siteOrigin={origin}>{link.label}<ArrowUpRight size={15} aria-hidden /></ContentAnchor></li>
        ))}</ul>}
      </header>
      <section className="work-contributions" aria-labelledby="work-contributions">
        <h2 id="work-contributions">Contributions</h2>
        {work.body
          ? <PublicMarkdown source={work.body} />
          : <ul className="experience-summary"><li>{work.summary}</li></ul>}
      </section>
    </article>
  );
}
