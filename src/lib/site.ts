export function siteUrl() {
  return new URL(process.env.SITE_URL || "http://localhost:3000");
}

export const sections = {
  projects: { title: "Projects", description: "Applications, tools, and systems I’ve built or am working on." },
  writing: { title: "Blog", description: "Technical articles, project notes, and things I’ve learned." },
  work: { title: "Work", description: "The teams I’ve worked with, what I built, and the tools I used." },
  knowledge: { title: "Knowledge", description: "Short engineering notes and reading notes on research papers." },
  "open-source": { title: "Open source", description: "Public repositories and a record of open-source contributions." },
} as const;

export type Section = keyof typeof sections;

export function isSection(value: string): value is Section {
  return Object.hasOwn(sections, value);
}
