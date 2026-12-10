import type { Metadata } from "next";
import { ExperienceList } from "@/components/experience-list";
import { TechnologyIcons, technologyKey } from "@/components/technology-icons";
import { getPublishedWork } from "@/lib/work";
import { sections } from "@/lib/site";

export const metadata: Metadata = { ...sections.work, alternates: { canonical: "/work" } };

export default async function WorkPage() {
  const roles = await getPublishedWork();
  const technologies = [...new Map(roles.flatMap((role) =>
    role.technologies.map((name) => [technologyKey(name), name] as const),
  )).values()];

  return (
    <div className="work-index">
      <header className="page-heading work-heading">
        <h1>Work</h1>
        <p>{sections.work.description}</p>
      </header>
      {roles.length
        ? <ExperienceList roles={roles} />
        : <p className="empty-state">No roles published yet.</p>}
      {technologies.length > 0 && <section className="work-background" aria-labelledby="skills-title">
        <h2 id="skills-title">Technical skills</h2>
        <TechnologyIcons technologies={technologies} />
      </section>}
    </div>
  );
}
