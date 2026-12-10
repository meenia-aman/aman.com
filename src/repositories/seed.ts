import { database } from "../db/client";
import { entries, siteProfile, workExperience } from "../db/schema";
import type { EntryInput, Profile, WorkInput } from "../lib/content-model";

export function initializePortfolio(profile: Profile, content: EntryInput[], work: WorkInput[]) {
  return database().transaction(async (tx) => {
    // The profile row marks initial import so reruns never resurrect deleted entries.
    const [inserted] = await tx.insert(siteProfile).values({ id: "main", data: profile })
      .onConflictDoNothing().returning({ id: siteProfile.id });
    if (!inserted) return false;
    if (content.length) await tx.insert(entries).values(content).onConflictDoNothing();
    if (work.length) await tx.insert(workExperience).values(work).onConflictDoNothing();
    return true;
  });
}
