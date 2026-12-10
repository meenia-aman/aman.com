import "server-only";
import { cache } from "react";
import { initialEntries } from "@/content/initial";
import { workRepository } from "@/repositories/work";
import { workFromEntry, type Work } from "./content-model";

const localWork = initialEntries.filter((entry) => entry.kind === "experience").map((entry) => ({
  ...workFromEntry(entry), id: `experience:${entry.slug}`, version: 1,
}));

export const getPublishedWork = cache(async (): Promise<Work[]> => {
  if (!process.env.DATABASE_URL) return localWork.filter((entry) => entry.status === "published");
  return workRepository.listPublished();
});

export const getWorkBySlug = cache(async (slug: string): Promise<Work | undefined> => {
  if (!process.env.DATABASE_URL) return localWork.find((entry) => entry.slug === slug && entry.status === "published");
  return workRepository.findPublished(slug);
});
