import "server-only";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { database } from "@/db/client";
import { articleMedia, entries } from "@/db/schema";
import type { Entry, EntryInput, Kind } from "@/lib/content-model";
import type { EntrySummary } from "@/lib/queries";
import { enqueueObjectDeletes } from "@/repositories/storage-cleanup";

type Id = Pick<Entry, "id">;
type AdminContent = Pick<Entry, "id" | "kind" | "slug" | "title" | "status" | "sortOrder" | "featured">;
type AdminArticle = Pick<Entry, "id" | "slug" | "title" | "status"> & { category: string; date: string | null };

export interface EntryRepository {
  listPublished(kinds?: Kind[]): Promise<EntrySummary[]>;
  findPublished(kinds: Kind[], slug: string): Promise<Entry | undefined>;
  listAdminContent(): Promise<AdminContent[]>;
  listAdminArticles(): Promise<AdminArticle[]>;
  findEditable(id: string): Promise<Entry | undefined>;
  create(data: EntryInput): Promise<Id | undefined>;
  update(id: string, version: number, data: EntryInput, mediaIds: string[]): Promise<Id | "missing-media" | undefined>;
  delete(id: string, version: number): Promise<Pick<Entry, "kind"> | undefined>;
  /** Records the note an entry was imported from. Leaves the version alone so an open editor can still save. */
  linkSource(id: string, sourceItemId: string): Promise<void>;
}

const summary = {
  id: entries.id, kind: entries.kind, slug: entries.slug, title: entries.title,
  summary: entries.summary, label: entries.label, visual: entries.visual, period: entries.period,
  tags: entries.tags, links: entries.links, contentDate: entries.contentDate, sortOrder: entries.sortOrder,
  featured: entries.featured, status: entries.status, articleCategory: entries.articleCategory, technologies: entries.technologies,
};

export const entryRepository: EntryRepository = {
  async listPublished(kinds) {
    if (kinds?.length === 0) return [];
    return database().select(summary).from(entries).where(and(
      eq(entries.status, "published"), ne(entries.kind, "experience"), kinds ? inArray(entries.kind, kinds) : undefined,
    ));
  },

  async findPublished(kinds, slug) {
    const [entry] = await database().select().from(entries).where(and(
      eq(entries.slug, slug), eq(entries.status, "published"), inArray(entries.kind, kinds), ne(entries.kind, "experience"),
    ));
    if (!entry) return undefined;
    // Public pages never learn which private note an entry came from.
    const published: Entry = { ...entry };
    delete published.sourceItemId;
    return published;
  },

  async listAdminContent() {
    return database().select({
      id: entries.id, kind: entries.kind, slug: entries.slug, title: entries.title,
      status: entries.status, sortOrder: entries.sortOrder, featured: entries.featured,
    }).from(entries).where(and(ne(entries.kind, "experience"), ne(entries.kind, "article")))
      .orderBy(asc(entries.sortOrder), desc(entries.updatedAt), asc(entries.title));
  },

  async listAdminArticles() {
    return database().select({
      id: entries.id, slug: entries.slug, title: entries.title, category: entries.articleCategory,
      status: entries.status, date: entries.contentDate,
    }).from(entries).where(eq(entries.kind, "article")).orderBy(desc(entries.updatedAt), asc(entries.title));
  },

  async findEditable(id) {
    const [entry] = await database().select().from(entries).where(and(eq(entries.id, id), ne(entries.kind, "experience")));
    return entry;
  },

  async create(data) {
    const [entry] = await database().insert(entries).values(data).returning({ id: entries.id });
    return entry;
  },

  update(id, version, data, mediaIds) {
    return database().transaction(async (tx) => {
      if (mediaIds.length) {
        // Media deletion takes the same entry lock before checking references.
        await tx.select({ id: entries.id }).from(entries).where(eq(entries.id, id)).for("update");
        const assets = await tx.select({ id: articleMedia.id }).from(articleMedia).where(and(
          eq(articleMedia.entryId, id), inArray(articleMedia.id, mediaIds),
        ));
        if (assets.length !== mediaIds.length) return "missing-media";
      }
      const [entry] = await tx.update(entries).set({
        ...data, version: sql`${entries.version} + 1`, updatedAt: new Date(),
      }).where(and(eq(entries.id, id), eq(entries.version, version), ne(entries.kind, "experience")))
        .returning({ id: entries.id });
      return entry;
    });
  },

  async linkSource(id, sourceItemId) {
    await database().update(entries).set({ sourceItemId }).where(eq(entries.id, id));
  },

  delete(id, version) {
    return database().transaction(async (tx) => {
      const objects = await tx.select({ imageKey: articleMedia.imageKey, sceneKey: articleMedia.sceneKey })
        .from(articleMedia).where(eq(articleMedia.entryId, id));
      const [entry] = await tx.delete(entries)
        .where(and(eq(entries.id, id), eq(entries.version, version), ne(entries.kind, "experience")))
        .returning({ kind: entries.kind });
      // Media rows cascade with the entry; their R2 objects are removed after commit.
      if (entry) await enqueueObjectDeletes(tx, objects.flatMap(({ imageKey, sceneKey }) => [imageKey, sceneKey]));
      return entry;
    });
  },
};
