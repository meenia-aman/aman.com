import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { database } from "@/db/client";
import { siteProfile } from "@/db/schema";
import type { Profile } from "@/lib/content-model";

export interface ProfileRepository {
  find(): Promise<{ data: Profile; version: number } | undefined>;
  update(version: number, data: Profile): Promise<boolean>;
}

export const profileRepository: ProfileRepository = {
  async find() {
    const [profile] = await database().select({ data: siteProfile.data, version: siteProfile.version })
      .from(siteProfile).where(eq(siteProfile.id, "main"));
    return profile;
  },

  async update(version, data) {
    const [profile] = await database().update(siteProfile).set({
      data, version: sql`${siteProfile.version} + 1`, updatedAt: new Date(),
    }).where(and(eq(siteProfile.id, "main"), eq(siteProfile.version, version))).returning({ id: siteProfile.id });
    return Boolean(profile);
  },
};
