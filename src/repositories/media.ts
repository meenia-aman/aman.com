import "server-only";
import { and, asc, count, eq, inArray, isNull, sql } from "drizzle-orm";
import { database } from "@/db/client";
import { articleMedia, entries } from "@/db/schema";
import { maxMediaPerEntry, mediaReferences, supportsMedia, type ArticleMedia } from "@/lib/article-media";
import type { Status } from "@/lib/content-model";

export type MediaImage = { image: Buffer; width: number; height: number };
type MediaUpload = Pick<ArticleMedia, "alt" | "caption" | "sceneContext"> & {
  image?: MediaImage;
  imageSource: string | null;
  scene: string | null;
};
type PublicAsset = { image: Buffer; entryBody: string; entryStatus: Status; coverMediaId: string | null };
type MediaSize = Pick<ArticleMedia, "width" | "height">;
type Cover = Pick<ArticleMedia, "id" | "width" | "height" | "alt">;
type UploadResult = { status: "saved"; asset: ArticleMedia } | { status: "unsupported-entry" | "limit-reached" | "missing-source" };

export interface MediaRepository {
  list(entryId: string): Promise<ArticleMedia[]>;
  sizes(entryId: string, references: string[]): Promise<Record<string, MediaSize>>;
  findCover(entryId: string, coverId: string): Promise<Cover | undefined>;
  findScene(id: string): Promise<string | null | undefined>;
  findImage(id: string): Promise<PublicAsset | undefined>;
  upload(entryId: string, input: MediaUpload): Promise<UploadResult>;
  deleteIfUnused(id: string): Promise<"deleted" | "in-use" | "missing">;
}

const mediaColumns = {
  id: articleMedia.id,
  alt: articleMedia.alt,
  caption: articleMedia.caption,
  drawing: sql<boolean>`${articleMedia.scene} is not null`,
  width: articleMedia.width,
  height: articleMedia.height,
  sceneContext: articleMedia.sceneContext,
};
const dimensions = { id: articleMedia.id, width: articleMedia.width, height: articleMedia.height };

export const mediaRepository: MediaRepository = {
  async list(entryId) {
    return database().select(mediaColumns).from(articleMedia)
      .where(eq(articleMedia.entryId, entryId)).orderBy(asc(articleMedia.createdAt));
  },

  async sizes(entryId, references) {
    const rows = await database().select(dimensions).from(articleMedia)
      .where(and(eq(articleMedia.entryId, entryId), inArray(articleMedia.id, references)));
    return Object.fromEntries(rows.map(({ id, width, height }) => [id, { width, height }]));
  },

  async findCover(entryId, coverId) {
    const [cover] = await database().select({ ...dimensions, alt: articleMedia.alt })
      .from(articleMedia).where(and(eq(articleMedia.entryId, entryId), eq(articleMedia.id, coverId)));
    return cover;
  },

  async findScene(id) {
    const [asset] = await database().select({ scene: articleMedia.scene }).from(articleMedia).where(eq(articleMedia.id, id));
    return asset?.scene;
  },

  async findImage(id) {
    const [asset] = await database().select({
      image: articleMedia.image, entryBody: entries.body, entryStatus: entries.status, coverMediaId: entries.coverMediaId,
    }).from(articleMedia).innerJoin(entries, eq(articleMedia.entryId, entries.id)).where(eq(articleMedia.id, id));
    return asset;
  },

  upload(entryId, { image: uploaded, imageSource, ...details }) {
    return database().transaction(async (tx) => {
      const [entry] = await tx.select({ kind: entries.kind }).from(entries).where(eq(entries.id, entryId)).for("update");
      if (!entry || !supportsMedia(entry.kind)) return { status: "unsupported-entry" };
      const [usage] = await tx.select({ total: count() }).from(articleMedia).where(eq(articleMedia.entryId, entryId));
      if (usage.total >= maxMediaPerEntry) return { status: "limit-reached" };

      let image = uploaded;
      if (!image && imageSource) {
        [image] = await tx.select({ image: articleMedia.image, width: articleMedia.width, height: articleMedia.height })
          .from(articleMedia).where(and(
            eq(articleMedia.id, imageSource), eq(articleMedia.entryId, entryId), isNull(articleMedia.scene),
          ));
      }
      if (!image) return { status: "missing-source" };

      const [asset] = await tx.insert(articleMedia).values({ entryId, ...details, ...image }).returning(mediaColumns);
      return { status: "saved", asset };
    });
  },

  async deleteIfUnused(id) {
    const db = database();
    const [asset] = await db.select({ entryId: articleMedia.entryId }).from(articleMedia).where(eq(articleMedia.id, id));
    if (!asset) return "missing";
    return db.transaction(async (tx) => {
      const [entry] = await tx.select({ body: entries.body, coverMediaId: entries.coverMediaId })
        .from(entries).where(eq(entries.id, asset.entryId)).for("update");
      if (!entry) return "missing";
      if (entry.coverMediaId === id || mediaReferences(entry.body).includes(id)) return "in-use";
      await tx.delete(articleMedia).where(eq(articleMedia.id, id));
      return "deleted";
    });
  },
};
