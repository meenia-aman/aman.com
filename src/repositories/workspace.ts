import "server-only";
import { and, desc, eq, inArray, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import { database } from "@/db/client";
import { workspaceAssets, workspaceFolders, workspaceItemRefs, workspaceItems } from "@/db/schema";
import type { WorkspaceItemKind, WorkspaceRefType } from "@/lib/workspace";
import { postgresErrorCode } from "./postgres-error";
import { claimPendingUploads, enqueueObjectDeletes, type Transaction } from "./storage-cleanup";

export type WorkspaceFolder = { id: string; parentId: string | null; name: string; sortOrder: number; updatedAt: Date };
export type WorkspaceItemSummary = {
  id: string; folderId: string | null; kind: WorkspaceItemKind; title: string; pinned: boolean; sortOrder: number;
  version: number; hasPreview: boolean; updatedAt: Date;
};
export type WorkspaceItem = WorkspaceItemSummary & {
  contentKey: string | null; previewKey: string | null; fileName: string | null; mimeType: string | null;
  byteSize: number; tags: string[]; archivedAt: Date | null; createdAt: Date;
};
export type WorkspaceTree = { folders: WorkspaceFolder[]; items: WorkspaceItemSummary[] };
export type WorkspaceSearchResult = WorkspaceItemSummary & { snippet: string };
export type WorkspaceBacklink = {
  sourceItemId: string; title: string; kind: WorkspaceItemKind; targetBlockId: string | null; refType: WorkspaceRefType;
};

/** An image whose bytes the caller downloaded and hashed. Committing it records it in workspace_assets. */
export type VerifiedAsset = { sha256: string; key: string; byteSize: number; mimeType: string };

/** An object that exists in R2 under this item's prefix, checked by the caller with HeadObject. */
export type VerifiedUpload = { key: string; byteSize: number; contentType: string };
type ItemRef = { targetItemId: string; targetBlockId: string | null; refType: WorkspaceRefType };

export type FolderPatch = { name?: string; parentId?: string | null; sortOrder?: number; archived?: boolean };
export type ItemPatch = {
  title?: string; folderId?: string | null; fileName?: string; tags?: string[]; pinned?: boolean;
  sortOrder?: number; archived?: boolean;
  content?: VerifiedUpload & { searchText: string; refs: ItemRef[]; newAssets: VerifiedAsset[] };
  preview?: VerifiedUpload | null;
};

type FolderResult = { status: "saved"; folder: WorkspaceFolder } | { status: "missing" | "missing-parent" | "duplicate" | "cycle" };
type ItemResult = { status: "saved"; item: WorkspaceItem }
  | { status: "missing" | "conflict" | "missing-folder" | "upload-expired" };
type PurgeResult = "purged" | "missing" | "not-archived" | "conflict";

const folderColumns = {
  id: workspaceFolders.id, parentId: workspaceFolders.parentId, name: workspaceFolders.name,
  sortOrder: workspaceFolders.sortOrder, updatedAt: workspaceFolders.updatedAt,
};
const summaryColumns = {
  id: workspaceItems.id, folderId: workspaceItems.folderId, kind: workspaceItems.kind, title: workspaceItems.title,
  pinned: workspaceItems.pinned, sortOrder: workspaceItems.sortOrder, version: workspaceItems.version,
  hasPreview: sql<boolean>`${workspaceItems.previewKey} is not null`, updatedAt: workspaceItems.updatedAt,
};
const itemColumns = {
  ...summaryColumns,
  contentKey: workspaceItems.contentKey, previewKey: workspaceItems.previewKey, fileName: workspaceItems.fileName,
  mimeType: workspaceItems.mimeType, byteSize: workspaceItems.byteSize, tags: workspaceItems.tags,
  archivedAt: workspaceItems.archivedAt, createdAt: workspaceItems.createdAt,
};

type Db = ReturnType<typeof database> | Transaction;

/** Serializes structural changes (moves, restores, purges) so concurrent requests cannot create a cycle. */
async function lockTree(tx: Transaction) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('workspace_tree'))`);
}

/** Folders reachable from the root without passing through an archived folder. */
async function liveFolderIds(db: Db): Promise<Set<string>> {
  const rows = await db.execute<{ id: string }>(sql`
    with recursive live as (
      select id from workspace_folders where parent_id is null and archived_at is null
      union all
      select f.id from workspace_folders f join live on f.parent_id = live.id where f.archived_at is null
    ) select id from live`);
  return new Set(rows.map(({ id }) => id));
}

/** The folder and every descendant, archived or not. */
async function subtreeIds(db: Db, id: string): Promise<string[]> {
  const rows = await db.execute<{ id: string }>(sql`
    with recursive tree as (
      select id from workspace_folders where id = ${id}
      union all
      select f.id from workspace_folders f join tree on f.parent_id = tree.id
    ) select id from tree`);
  return rows.map((row) => row.id);
}

function inLiveFolder(live: Set<string>) {
  return live.size
    ? or(isNull(workspaceItems.folderId), inArray(workspaceItems.folderId, [...live]))!
    : isNull(workspaceItems.folderId);
}

async function folderUpdate(tx: Transaction, id: string, values: Partial<typeof workspaceFolders.$inferInsert>): Promise<FolderResult> {
  try {
    // A savepoint keeps the outer transaction usable after a unique violation.
    const [folder] = await tx.transaction((savepoint) => savepoint.update(workspaceFolders)
      .set({ ...values, updatedAt: new Date() }).where(eq(workspaceFolders.id, id)).returning(folderColumns));
    return folder ? { status: "saved", folder } : { status: "missing" };
  } catch (error) {
    if (postgresErrorCode(error) === "23505") return { status: "duplicate" };
    throw error;
  }
}

async function syncRefs(tx: Transaction, sourceItemId: string, refs: ItemRef[]) {
  await tx.delete(workspaceItemRefs).where(eq(workspaceItemRefs.sourceItemId, sourceItemId));
  const targets = [...new Set(refs.map(({ targetItemId }) => targetItemId))].filter((id) => id !== sourceItemId);
  if (!targets.length) return;
  // References to items that no longer exist are dropped rather than failing the save.
  // KEY SHARE keeps targets from being purged before the insert, without blocking their own saves.
  const existing = new Set((await tx.select({ id: workspaceItems.id }).from(workspaceItems)
    .where(inArray(workspaceItems.id, targets)).for("key share")).map(({ id }) => id));
  const rows = refs.filter(({ targetItemId }) => existing.has(targetItemId)).map((ref) => ({ sourceItemId, ...ref }));
  if (rows.length) await tx.insert(workspaceItemRefs).values(rows).onConflictDoNothing();
}

/** Thrown inside a transaction to roll back every write made so far and report a status. */
class RollBack extends Error {
  constructor(readonly status: "upload-expired") {
    super(status);
  }
}

function updateItemInTransaction(id: string, version: number, { archived, content, preview, ...patch }: ItemPatch): Promise<ItemResult> {
  return database().transaction(async (tx) => {
    const structural = patch.folderId !== undefined || archived === false;
    if (structural) await lockTree(tx);
    const [current] = await tx.select({
      version: workspaceItems.version, folderId: workspaceItems.folderId,
      contentKey: workspaceItems.contentKey, previewKey: workspaceItems.previewKey,
    // NO KEY UPDATE, so saves of two notes that reference each other don't deadlock on FK checks.
    }).from(workspaceItems).where(eq(workspaceItems.id, id)).for("no key update");
    if (!current) return { status: "missing" };
    if (current.version !== version) return { status: "conflict" };

    const values: Partial<typeof workspaceItems.$inferInsert> = { ...patch };
    if (structural) {
      const live = await liveFolderIds(tx);
      if (patch.folderId && !live.has(patch.folderId)) return { status: "missing-folder" };
      const folderId = patch.folderId === undefined ? current.folderId : patch.folderId;
      if (archived === false && folderId && !live.has(folderId)) values.folderId = null;
    }
    if (archived !== undefined) values.archivedAt = archived ? new Date() : null;

    const replaced: (string | null)[] = [];
    const claimed: string[] = [];
    if (content && content.key !== current.contentKey) {
      Object.assign(values, {
        contentKey: content.key, byteSize: content.byteSize, searchText: content.searchText, mimeType: content.contentType,
      });
      replaced.push(current.contentKey);
      claimed.push(content.key);
    } else if (content) {
      values.searchText = content.searchText;
    }
    if (preview !== undefined && preview?.key !== current.previewKey) {
      values.previewKey = preview?.key ?? null;
      replaced.push(current.previewKey);
      if (preview) claimed.push(preview.key);
    }
    // Throwing rolls back the claims and any earlier writes in this transaction.
    // New images must still be pending: if a cleanup run deleted one, the save fails instead of saving a broken reference.
    const newAssets = content?.newAssets ?? [];
    if (!(await claimPendingUploads(tx, [...claimed, ...newAssets.map((asset) => asset.key)]))) throw new RollBack("upload-expired");
    if (newAssets.length) {
      await tx.insert(workspaceAssets).values(newAssets.map(({ sha256, byteSize, mimeType }) => ({ sha256, byteSize, mimeType })))
        .onConflictDoNothing();
    }

    const [item] = await tx.update(workspaceItems).set({
      ...values, version: sql`${workspaceItems.version} + 1`, updatedAt: new Date(),
    }).where(eq(workspaceItems.id, id)).returning(itemColumns);
    if (content) await syncRefs(tx, id, content.refs);
    await enqueueObjectDeletes(tx, replaced);
    return { status: "saved", item };
  });
}

export const workspaceRepository = {
  async tree(): Promise<WorkspaceTree> {
    const db = database();
    const live = await liveFolderIds(db);
    const [folders, items] = await Promise.all([
      live.size ? db.select(folderColumns).from(workspaceFolders).where(inArray(workspaceFolders.id, [...live])) : [],
      db.select(summaryColumns).from(workspaceItems).where(and(isNull(workspaceItems.archivedAt), inLiveFolder(live))),
    ]);
    return { folders, items };
  },

  /** Top-level trash: archived folders and items whose parent is still live. Their contents restore with them. */
  async trash(): Promise<WorkspaceTree> {
    const db = database();
    const live = await liveFolderIds(db);
    const liveParent = live.size
      ? or(isNull(workspaceFolders.parentId), inArray(workspaceFolders.parentId, [...live]))!
      : isNull(workspaceFolders.parentId);
    const [folders, items] = await Promise.all([
      db.select(folderColumns).from(workspaceFolders).where(and(isNotNull(workspaceFolders.archivedAt), liveParent)),
      db.select(summaryColumns).from(workspaceItems).where(and(isNotNull(workspaceItems.archivedAt), inLiveFolder(live))),
    ]);
    return { folders, items };
  },

  async createFolder(name: string, parentId: string | null): Promise<FolderResult> {
    return database().transaction(async (tx) => {
      if (parentId) {
        await lockTree(tx);
        if (!(await liveFolderIds(tx)).has(parentId)) return { status: "missing-parent" };
      }
      try {
        const [folder] = await tx.transaction((savepoint) => savepoint.insert(workspaceFolders)
          .values({ name, parentId }).returning(folderColumns));
        return { status: "saved", folder };
      } catch (error) {
        if (postgresErrorCode(error) === "23505") return { status: "duplicate" };
        throw error;
      }
    });
  },

  async updateFolder(id: string, { archived, ...patch }: FolderPatch): Promise<FolderResult> {
    return database().transaction(async (tx) => {
      await lockTree(tx);
      const [folder] = await tx.select({ parentId: workspaceFolders.parentId }).from(workspaceFolders)
        .where(eq(workspaceFolders.id, id)).for("update");
      if (!folder) return { status: "missing" };

      const values: Partial<typeof workspaceFolders.$inferInsert> = { ...patch };
      if (archived !== undefined) values.archivedAt = archived ? new Date() : null;

      const parentId = patch.parentId === undefined ? folder.parentId : patch.parentId;
      const live = await liveFolderIds(tx);
      if (patch.parentId) {
        if ((await subtreeIds(tx, id)).includes(patch.parentId)) return { status: "cycle" };
        if (!live.has(patch.parentId)) return { status: "missing-parent" };
      }
      // A folder restored into a parent that is no longer live moves to the root so it stays visible.
      if (archived === false && parentId && !live.has(parentId)) values.parentId = null;
      return folderUpdate(tx, id, values);
    });
  },

  /** Permanently deletes an archived folder, its subfolders, and their items, and queues their R2 objects. */
  async purgeFolder(id: string): Promise<PurgeResult> {
    return database().transaction(async (tx) => {
      await lockTree(tx);
      const [folder] = await tx.select({ archivedAt: workspaceFolders.archivedAt }).from(workspaceFolders)
        .where(eq(workspaceFolders.id, id)).for("update");
      if (!folder) return "missing";
      if (!folder.archivedAt) return "not-archived";
      const folderIds = await subtreeIds(tx, id);
      const removed = await tx.delete(workspaceItems).where(inArray(workspaceItems.folderId, folderIds))
        .returning({ contentKey: workspaceItems.contentKey, previewKey: workspaceItems.previewKey });
      await enqueueObjectDeletes(tx, removed.flatMap(({ contentKey, previewKey }) => [contentKey, previewKey]));
      await tx.delete(workspaceFolders).where(eq(workspaceFolders.id, id));
      return "purged";
    });
  },

  async createItem(input: { kind: WorkspaceItemKind; title: string; folderId: string | null; fileName?: string }) {
    return database().transaction(async (tx): Promise<ItemResult> => {
      if (input.folderId) {
        await lockTree(tx);
        if (!(await liveFolderIds(tx)).has(input.folderId)) return { status: "missing-folder" };
      }
      const [item] = await tx.insert(workspaceItems).values({
        kind: input.kind, title: input.title, folderId: input.folderId,
        fileName: input.kind === "file" ? input.fileName ?? input.title : null,
      }).returning(itemColumns);
      return { status: "saved", item };
    });
  },

  /** The hashes among `hashes` that are verified images. */
  async knownAssets(hashes: string[]): Promise<Set<string>> {
    if (!hashes.length) return new Set();
    const rows = await database().select({ sha256: workspaceAssets.sha256 }).from(workspaceAssets)
      .where(inArray(workspaceAssets.sha256, hashes));
    return new Set(rows.map(({ sha256 }) => sha256));
  },

  async findItem(id: string): Promise<WorkspaceItem | undefined> {
    const [item] = await database().select(itemColumns).from(workspaceItems).where(eq(workspaceItems.id, id));
    return item;
  },

  async updateItem(id: string, version: number, patch: ItemPatch): Promise<ItemResult> {
    try {
      return await updateItemInTransaction(id, version, patch);
    } catch (error) {
      if (error instanceof RollBack) return { status: error.status };
      throw error;
    }
  },

  async purgeItem(id: string, version: number): Promise<PurgeResult> {
    return database().transaction(async (tx) => {
      const [item] = await tx.select({ version: workspaceItems.version, archivedAt: workspaceItems.archivedAt })
        .from(workspaceItems).where(eq(workspaceItems.id, id)).for("update");
      if (!item) return "missing";
      if (item.version !== version) return "conflict";
      if (!item.archivedAt) return "not-archived";
      const [removed] = await tx.delete(workspaceItems).where(eq(workspaceItems.id, id))
        .returning({ contentKey: workspaceItems.contentKey, previewKey: workspaceItems.previewKey });
      await enqueueObjectDeletes(tx, [removed?.contentKey, removed?.previewKey]);
      return "purged";
    });
  },

  async backlinks(id: string): Promise<WorkspaceBacklink[]> {
    const db = database();
    const live = await liveFolderIds(db);
    return db.select({
      sourceItemId: workspaceItemRefs.sourceItemId, title: workspaceItems.title, kind: workspaceItems.kind,
      targetBlockId: workspaceItemRefs.targetBlockId, refType: workspaceItemRefs.refType,
    }).from(workspaceItemRefs).innerJoin(workspaceItems, eq(workspaceItemRefs.sourceItemId, workspaceItems.id))
      .where(and(eq(workspaceItemRefs.targetItemId, id), isNull(workspaceItems.archivedAt), inLiveFolder(live)))
      .orderBy(workspaceItems.title);
  },

  /** Prefix search over title, extracted text, and tags. An empty query returns recent items. */
  async search(query: string, limit = 20): Promise<WorkspaceSearchResult[]> {
    const db = database();
    const live = await liveFolderIds(db);
    const visible = and(isNull(workspaceItems.archivedAt), inLiveFolder(live));
    const columns = { ...summaryColumns, snippet: sql<string>`left(${workspaceItems.searchText}, 160)` };
    const words = query.toLowerCase().match(/[\p{L}\p{N}_]+/gu)?.slice(0, 8) ?? [];
    if (!words.length) {
      return db.select(columns).from(workspaceItems).where(visible).orderBy(desc(workspaceItems.updatedAt)).limit(limit);
    }

    // Must match the workspace_items_search index expression.
    const vector = sql`to_tsvector('simple', ${workspaceItems.title} || ' ' || ${workspaceItems.searchText})`;
    const tsquery = sql`to_tsquery('simple', ${words.map((word) => `${word}:*`).join(" & ")})`;
    // `_` is a LIKE wildcard and can appear in words; match it literally.
    const prefix = (word: string) => `${word.replaceAll("_", "\\_")}%`;
    const tagPatterns = sql.join(words.map((word) => sql`${prefix(word)}`), sql`, `);
    const tagMatch: SQL = sql`exists (select 1 from unnest(${workspaceItems.tags}) tag where lower(tag) like any (array[${tagPatterns}]))`;
    return db.select(columns).from(workspaceItems)
      .where(and(visible, or(sql`${vector} @@ ${tsquery}`, tagMatch)))
      .orderBy(desc(sql`ts_rank(${vector}, ${tsquery}) + case when lower(${workspaceItems.title}) like ${prefix(words[0])} then 1 else 0 end`), desc(workspaceItems.updatedAt))
      .limit(limit);
  },
};
