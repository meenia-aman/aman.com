import { MapPin } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { EntryList, KnowledgeCard, ProjectCards, TextLink } from "@/components/entries";
import { SocialLinks } from "@/components/site-chrome";
import { getProfile, getPublished } from "@/lib/content";

export const metadata: Metadata = { alternates: { canonical: "/", types: { "application/rss+xml": "/feed.xml" } } };

export default async function Home() {
  const [profile, entries] = await Promise.all([getProfile(), getPublished(["project", "article", "note", "paper"])]);
  const featured = entries.filter((entry) => entry.kind === "project" && entry.featured);
  const articles = entries.filter((entry) => entry.kind === "article").slice(0, 3);
  const knowledge = entries.filter((entry) => entry.kind === "note" || entry.kind === "paper").slice(0, 2);

  return (
    <>
      <section className="intro" aria-labelledby="intro-title">
        <div className="intro-copy">
          <p className="eyebrow role-label"><span aria-hidden />{profile.role}</p>
          <h1 id="intro-title">{profile.name}</h1>
          <p className="intro-text">{profile.intro}</p>
          <SocialLinks links={profile.links} />
        </div>
        {(profile.portrait || profile.location) && (
          <div className="intro-aside">
            {profile.portrait && <div className="portrait-frame">
              <Image src={profile.portrait} alt={profile.name} width={184} height={184} unoptimized preload className="portrait" />
            </div>}
            {profile.location && <p><MapPin size={14} aria-hidden />{profile.location}</p>}
          </div>
        )}
      </section>

      {featured.length > 0 && (
        <section className="home-section" aria-labelledby="work-title">
          <div className="section-heading"><h2 id="work-title">Selected work</h2><TextLink href="/projects">All projects</TextLink></div>
          <ProjectCards entries={featured} />
        </section>
      )}

      <div className="home-reading">
        <section className="home-section" aria-labelledby="writing-title">
          <div className="section-heading"><h2 id="writing-title">Recent writing</h2><TextLink href="/writing">All writing</TextLink></div>
          {articles.length ? <EntryList entries={articles} dated /> : <p className="muted">No articles published yet.</p>}
        </section>
        <section className="home-section" aria-labelledby="knowledge-title">
          <div className="section-heading"><h2 id="knowledge-title">Knowledge base</h2></div>
          <p className="section-description">Engineering notes and paper reading notes.</p>
          {knowledge.map((entry) => <KnowledgeCard key={entry.id} entry={entry} />)}
          <TextLink href="/knowledge">Explore knowledge</TextLink>
        </section>
      </div>
    </>
  );
}
