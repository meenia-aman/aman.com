import Link from "next/link";
import { ArrowUpRight, MapPin } from "lucide-react";
import type { Work } from "@/lib/content-model";
import { workHighlights } from "@/lib/work-highlights";
import { PublicMarkdown } from "./markdown";
import { TechnologyIcons } from "./technology-icons";

export function ExperienceList({ roles }: { roles: Work[] }) {
  return (
    <ol className="experience-list" role="list">
      {roles.map((work) => {
        const highlights = workHighlights(work.body);

        return (
          <li key={work.id} className="experience-item">
            <article>
              <header className="experience-heading">
                <div>
                  <h2><Link href={`/work/${work.slug}`}>{work.employer}<ArrowUpRight size={16} aria-hidden /></Link></h2>
                  <p className="experience-role">{work.role}</p>
                </div>
                {(work.period || work.location) && <div className="experience-meta">
                  {work.period && <span>{work.period}</span>}
                  {work.location && <span><MapPin size={13} aria-hidden />{work.location}</span>}
                </div>}
              </header>
              <TechnologyIcons technologies={work.technologies} />
              <div className="experience-contributions">
                <h3 className="experience-label">Contributions</h3>
                {highlights
                  ? <PublicMarkdown source={highlights} />
                  : <ul className="experience-summary"><li>{work.summary}</li></ul>}
              </div>
            </article>
          </li>
        );
      })}
    </ol>
  );
}
