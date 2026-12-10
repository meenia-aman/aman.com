import "server-only";
import { cache } from "react";
import { initialEntries, initialProfile } from "../content/initial";
import { entryRepository } from "@/repositories/entries";
import { profileRepository } from "@/repositories/profiles";
import { contentPathMatches, publicStates, type EntrySummary } from "./queries";
import { entryFromWork, type Entry, type Kind } from "./content-model";
import { getPublishedWork } from "./work";

const previewEntries: Entry[] = initialEntries.filter((entry) => entry.kind !== "experience")
  .map((entry) => ({ ...entry, id: `${entry.kind}:${entry.slug}`, version: 1 }));

export const getProfile = cache(async () => {
  if (!process.env.DATABASE_URL) return initialProfile;
  const profile = await profileRepository.find();
  return profile?.data ?? initialProfile;
});

function summarize(entry: Entry): EntrySummary {
  const { id, kind, slug, title, summary, label, visual, period, tags, links, contentDate, sortOrder, featured, status, articleCategory, technologies } = entry;
  return { id, kind, slug, title, summary, label, visual, period, tags, links, contentDate, sortOrder, featured, status, articleCategory, technologies };
}

export async function getPublished(kinds?: Kind[]): Promise<EntrySummary[]> {
  const types = kinds?.filter((kind) => kind !== "experience");
  const work = !kinds || kinds.includes("experience") ? getPublishedWork() : [];
  const content = types?.length === 0 ? [] : process.env.DATABASE_URL
    ? entryRepository.listPublished(types)
    : previewEntries.filter((entry) => entry.status === publicStates && (!types || types.some((type) => type === entry.kind))).map(summarize);
  const [records, roles] = await Promise.all([content, work]);
  return [...records, ...roles.map((role) => summarize(entryFromWork(role)))].sort((a, b) =>
    a.sortOrder - b.sortOrder || (b.contentDate ?? "").localeCompare(a.contentDate ?? "") ||
    a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}

export const getPublishedEntry = cache(async (section: string, slug: string): Promise<Entry | undefined> => {
  const allowed = contentPathMatches(section).filter((kind) => kind !== "experience");
  if (!allowed.length) return;
  if (!process.env.DATABASE_URL) return previewEntries.find((entry) => entry.slug === slug && entry.status === publicStates && allowed.some((kind) => kind === entry.kind));
  return entryRepository.findPublished(allowed, slug);
});
