import { loadEnvConfig } from "@next/env";
import { closeDatabase } from "../src/db/client";
import { initializePortfolio } from "../src/repositories/seed";
import { initialEntries, initialProfile } from "../src/content/initial";
import { workFromEntry } from "../src/lib/content-model";
import { entrySchema } from "../src/validation/entry";
import { profileSchema } from "../src/validation/profile";
import { workSchema } from "../src/validation/work";

loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

async function seed() {
  const profile = profileSchema.parse(initialProfile);
  const content = initialEntries.filter((entry) => entry.kind !== "experience").map((entry) => entrySchema.parse(entry));
  const work = initialEntries.filter((entry) => entry.kind === "experience").map((entry) => workSchema.parse(workFromEntry(entry)));

  const initialized = await initializePortfolio(profile, content, work);
  console.log(initialized
    ? `Initialized profile and imported ${content.length} content entries and ${work.length} work records.`
    : "Portfolio content has already been initialized.");
}

seed().catch((error: unknown) => {
  console.error("Portfolio seeding failed.", error);
  process.exitCode = 1;
}).finally(closeDatabase);
