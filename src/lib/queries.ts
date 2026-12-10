import { categories, kinds, type Entry } from "./content-model";

export type EntrySummary = Omit<Entry, "body" | "version" | "takeaways" | "coverMediaId">;
export const publicStates = "published" as const;

export function contentPathMatches(section: string) {
  return kinds.filter((kind) => categories[kind].section === section);
}
