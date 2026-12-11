export const kinds = ["project", "article", "note", "paper", "contribution", "experience", "education"] as const;
export const editableKinds = kinds.filter((kind) => kind !== "experience" && kind !== "contribution");
export const statuses = ["draft", "published", "archived"] as const;
export const visuals = ["none", "webhook", "code", "messages", "terminal", "layers"] as const;
export type Kind = (typeof kinds)[number];
export type Status = (typeof statuses)[number];
export type Visual = (typeof visuals)[number];
export type ContentLink = { label: string; url: string };

export const categories = {
  project: { label: "Project", section: "projects" },
  article: { label: "Article", section: "writing" },
  note: { label: "Note", section: "knowledge" },
  paper: { label: "Paper note", section: "knowledge" },
  contribution: { label: "Contribution", section: "open-source" },
  experience: { label: "Experience", section: "work" },
  education: { label: "Education", section: "work" },
} satisfies Record<Kind, { label: string; section: string }>;

export type Profile = {
  name: string;
  role: string;
  intro: string;
  location: string;
  portrait: string;
  bio: string;
  interests: string[];
  links: ContentLink[];
};

export type EntryInput = {
  kind: Kind;
  slug: string;
  title: string;
  summary: string;
  body: string;
  status: Status;
  visual: Visual;
  label: string;
  period: string;
  contentDate: string | null;
  tags: string[];
  links: ContentLink[];
  featured: boolean;
  sortOrder: number;
  articleCategory: string;
  technologies: string[];
  takeaways: string[];
  coverMediaId: string | null;
};

/** `sourceItemId` is the workspace note the entry was last imported from, for admin pages only. */
export type Entry = EntryInput & { id: string; version: number; sourceItemId?: string | null };

export type WorkInput = {
  slug: string;
  employer: string;
  role: string;
  location: string;
  period: string;
  summary: string;
  body: string;
  technologies: string[];
  links: ContentLink[];
  status: Status;
  sortOrder: number;
};

export type Work = WorkInput & { id: string; version: number };

export function workFromEntry(entry: EntryInput): WorkInput {
  return {
    slug: entry.slug, employer: entry.title, role: entry.label, location: "", period: entry.period,
    summary: entry.summary, body: entry.body, technologies: entry.tags, links: entry.links,
    status: entry.status, sortOrder: entry.sortOrder,
  };
}

export function entryFromWork(work: Work): Entry {
  return {
    id: work.id, version: work.version, kind: "experience", slug: work.slug, title: work.employer,
    label: work.role, summary: work.summary, body: work.body, status: work.status, period: work.period,
    tags: work.technologies, links: work.links, sortOrder: work.sortOrder, visual: "none",
    contentDate: null, featured: false, articleCategory: "", technologies: [], takeaways: [], coverMediaId: null,
  };
}

export function entryPath(entry: Pick<EntryInput, "kind" | "slug">) {
  if (entry.kind === "education") return `/work/education/${entry.slug}`;
  return `/${categories[entry.kind].section}/${entry.slug}`;
}

export function formatDate(date: string, short = false) {
  return new Intl.DateTimeFormat("en", {
    month: short ? "short" : "long", day: "numeric", year: "numeric", timeZone: "UTC",
  }).format(new Date(date));
}
