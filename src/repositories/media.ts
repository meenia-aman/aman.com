import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, count, eq, inArray, isNull, sql } from "drizzle-orm";
import { database } from "@/db/client";
import { articleMedia, entries } from "@/db/schema";
import { maxMediaPerEntry, mediaReferences, supportsMedia, type ArticleMedia } from "@/lib/article-media";
import type { Status } from "@/lib/content-model";
import { enqueueObjectDeletes } from "@/repositories/storage-cleanup";
import { mediaImageKey, mediaImageType, mediaSceneKey, sceneType } from "@/lib/storage/keys";
import { copyObject, deleteObjects, getObjectBytes, putObject } from "@/lib/storage/r2";

export type MediaImage = { image: Buffer; width: number; height: number };
type MediaUpload = Pick<ArticleMedia, "alt" | "caption" | "sceneContext"> & {
  image?: MediaImage;
  imageSource: string | null;
  scene: string | null;
  /** What a figure imported from the workspace was copied from, so a re-import can reuse it. */
  sourceKey?: string;
};
/** `imageKey` is set for R2 rows; `image` is only returned for legacy rows that have not been backfilled. */
type PublicAsset = { imageKey: string | null; image: Buffer | null; entryBody: string; entryStatus: Status; coverMediaId: string | null };
type MediaSize = Pick<ArticleMedia, "width" | "height">;
type Cover = Pick<ArticleMedia, "id" | "width" | "height" | "alt">;
type UploadResult = { status: "saved"; asset: ArticleMedia } | { status: "unsupported-entry" | "limit-reached" | "missing-source" };

export interface MediaRepository {
  list(entryId: string): Promise<ArticleMedia[]>;
  sizes(entryId: string, references: string[]): Promise<Record<string, MediaSize>>;
  findCover(entryId: string, coverId: string): Promise<Cover | undefined>;
  findScene(id: string): Promise<string | null | undefined>;
  findImage(id: string): Promise<PublicAsset | undefined>;
  findBySource(entryId: string, sourceKeys: string[]): Promise<Map<string, ArticleMedia>>;
  upload(entryId: string, input: MediaUpload): Promise<UploadResult>;
  deleteIfUnused(id: string): Promise<"deleted" | "in-use" | "missing">;
}

const mediaColumns = {
  id: articleMedia.id,
  alt: articleMedia.alt,
  caption: articleMedia.caption,
  drawing: sql<boolean>`(${articleMedia.sceneKey} is not null or ${articleMedia.scene} is not null)`,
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
    const [asset] = await database().select({
      sceneKey: articleMedia.sceneKey,
      scene: sql<string | null>`case when ${articleMedia.sceneKey} is null then ${articleMedia.scene} end`,
    }).from(articleMedia).where(eq(articleMedia.id, id));
    if (!asset?.sceneKey) return asset?.scene;
    const bytes = await getObjectBytes(asset.sceneKey);
    return bytes ? Buffer.from(bytes).toString("utf8") : null;
  },

  async findImage(id) {
    const [asset] = await database().select({
      imageKey: articleMedia.imageKey,
      image: sql<Buffer | null>`case when ${articleMedia.imageKey} is null then ${articleMedia.image} end`,
      entryBody: entries.body, entryStatus: entries.status, coverMediaId: entries.coverMediaId,
    }).from(articleMedia).innerJoin(entries, eq(articleMedia.entryId, entries.id)).where(eq(articleMedia.id, id));
    return asset;
  },

  async findBySource(entryId, sourceKeys) {
    if (!sourceKeys.length) return new Map();
    const rows = await database().select({ ...mediaColumns, sourceKey: articleMedia.sourceKey }).from(articleMedia)
      .where(and(eq(articleMedia.entryId, entryId), inArray(articleMedia.sourceKey, sourceKeys)));
    return new Map(rows.map(({ sourceKey, ...asset }) => [sourceKey!, asset]));
  },

  async upload(entryId, { image: uploaded, imageSource, scene, ...details }) {
    const id = randomUUID();
    const imageKey = mediaImageKey(entryId, id);
    const sceneKey = scene ? mediaSceneKey(entryId, id) : null;
    const written: string[] = [];
    try {
      const result = await database().transaction(async (tx): Promise<UploadResult> => {
        const [entry] = await tx.select({ kind: entries.kind }).from(entries).where(eq(entries.id, entryId)).for("update");
        if (!entry || !supportsMedia(entry.kind)) return { status: "unsupported-entry" };
        const [usage] = await tx.select({ total: count() }).from(articleMedia).where(eq(articleMedia.entryId, entryId));
        if (usage.total >= maxMediaPerEntry) return { status: "limit-reached" };

        let stored: { width: number; height: number; imageBytes: number };
        if (uploaded) {
          await putObject(imageKey, uploaded.image, mediaImageType);
          written.push(imageKey);
          stored = { width: uploaded.width, height: uploaded.height, imageBytes: uploaded.image.byteLength };
        } else if (imageSource) {
          const [source] = await tx.select({
            imageKey: articleMedia.imageKey,
            image: sql<Buffer | null>`case when ${articleMedia.imageKey} is null then ${articleMedia.image} end`,
            imageBytes: articleMedia.imageBytes, width: articleMedia.width, height: articleMedia.height,
          }).from(articleMedia).where(and(
            eq(articleMedia.id, imageSource), eq(articleMedia.entryId, entryId),
            isNull(articleMedia.scene), isNull(articleMedia.sceneKey),
          ));
          if (!source || (!source.imageKey && !source.image)) return { status: "missing-source" };
          // Each row owns its object so deleting one attachment never breaks another.
          if (source.imageKey) await copyObject(source.imageKey, imageKey);
          else await putObject(imageKey, source.image!, mediaImageType);
          written.push(imageKey);
          stored = { width: source.width, height: source.height, imageBytes: source.imageBytes ?? source.image!.byteLength };
        } else {
          return { status: "missing-source" };
        }

        let sceneBytes: number | null = null;
        if (scene && sceneKey) {
          await putObject(sceneKey, scene, sceneType);
          written.push(sceneKey);
          sceneBytes = Buffer.byteLength(scene);
        }

        const [asset] = await tx.insert(articleMedia).values({
          id, entryId, ...details, ...stored, imageKey, sceneKey, sceneBytes,
        }).returning(mediaColumns);
        return { status: "saved", asset };
      });
      if (result.status !== "saved") await deleteObjects(written);
      return result;
    } catch (error) {
      await deleteObjects(written).catch(() => console.error("Could not remove R2 objects after a failed upload."));
      throw error;
    }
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
      const [removed] = await tx.delete(articleMedia).where(eq(articleMedia.id, id))
        .returning({ imageKey: articleMedia.imageKey, sceneKey: articleMedia.sceneKey });
      if (!removed) return "missing";
      await enqueueObjectDeletes(tx, [removed.imageKey, removed.sceneKey]);
      return "deleted";
    });
  },
};
