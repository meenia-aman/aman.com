import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { database } from "@/db/client";
import { workExperience } from "@/db/schema";
import type { Work, WorkInput } from "@/lib/content-model";

type Id = Pick<Work, "id">;

export interface WorkRepository {
  listPublished(): Promise<Work[]>;
  findPublished(slug: string): Promise<Work | undefined>;
  listAdmin(): Promise<Work[]>;
  find(id: string): Promise<Work | undefined>;
  create(data: WorkInput): Promise<Id | undefined>;
  update(id: string, version: number, data: WorkInput): Promise<Id | undefined>;
  delete(id: string, version: number): Promise<boolean>;
}

export const workRepository: WorkRepository = {
  async listPublished() {
    return database().select().from(workExperience).where(eq(workExperience.status, "published"))
      .orderBy(asc(workExperience.sortOrder), asc(workExperience.employer), asc(workExperience.id));
  },

  async findPublished(slug) {
    const [record] = await database().select().from(workExperience)
      .where(and(eq(workExperience.slug, slug), eq(workExperience.status, "published")));
    return record;
  },

  async listAdmin() {
    return database().select().from(workExperience).orderBy(asc(workExperience.sortOrder), asc(workExperience.employer));
  },

  async find(id) {
    const [record] = await database().select().from(workExperience).where(eq(workExperience.id, id));
    return record;
  },

  async create(data) {
    const [record] = await database().insert(workExperience).values(data).returning({ id: workExperience.id });
    return record;
  },

  async update(id, version, data) {
    const [record] = await database().update(workExperience)
      .set({ ...data, version: sql`${workExperience.version} + 1`, updatedAt: new Date() })
      .where(and(eq(workExperience.id, id), eq(workExperience.version, version)))
      .returning({ id: workExperience.id });
    return record;
  },

  async delete(id, version) {
    const [record] = await database().delete(workExperience)
      .where(and(eq(workExperience.id, id), eq(workExperience.version, version))).returning({ id: workExperience.id });
    return Boolean(record);
  },
};
