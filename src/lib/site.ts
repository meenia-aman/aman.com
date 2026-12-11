export function siteUrl() {
  return new URL(process.env.SITE_URL || "http://localhost:3000");
}

export const navLinks = [
  { href: "/", label: "Home" },
  { href: "/work", label: "Work" },
  { href: "/projects", label: "Projects" },
  { href: "/writing", label: "Blog" },
  { href: "/knowledge", label: "Knowledge" },
  { href: "/resume", label: "Resume" },
] as const;

export const sections = {
  projects: { title: "Projects", description: "Applications, tools, and systems I’ve built or am working on." },
  writing: { title: "Blog", description: "Technical articles, project notes, and things I’ve learned." },
  work: { title: "Work", description: "The teams I’ve worked with, what I built, and the tools I used." },
  knowledge: { title: "Knowledge", description: "Short engineering notes and reading notes on research papers." },
} as const;

export type Section = keyof typeof sections;

export function isSection(value: string): value is Section {
  return Object.hasOwn(sections, value);
}
