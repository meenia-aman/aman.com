import "server-only";
import { and, asc, count, eq, gt, inArray, lte, sql } from "drizzle-orm";
import { database } from "@/db/client";
import { r2CleanupQueue } from "@/db/schema";
import { deleteObjects } from "@/lib/storage/r2";

export type Transaction = Parameters<Parameters<ReturnType<typeof database>["transaction"]>[0]>[0];

function uniqueKeys(keys: (string | null | undefined)[]) {
  return [...new Set(keys.filter((key): key is string => Boolean(key)))];
}

/**
 * Records R2 keys for deletion. Call inside the transaction that stops referencing them.
 * A key that is already queued becomes due now.
 */
export async function enqueueObjectDeletes(tx: Transaction, keys: (string | null | undefined)[]) {
  const objectKeys = uniqueKeys(keys);
  if (!objectKeys.length) return;
  await tx.insert(r2CleanupQueue).values(objectKeys.map((objectKey) => ({ objectKey })))
    .onConflictDoUpdate({ target: r2CleanupQueue.objectKey, set: { deleteAfter: sql`now()` } });
}

/** Queues a presigned upload for deletion unless it is committed before `delayMs` passes. */
export async function registerPendingUpload(key: string, delayMs: number) {
  await database().insert(r2CleanupQueue).values({ objectKey: key, deleteAfter: new Date(Date.now() + delayMs) })
    .onConflictDoNothing();
}

/**
 * Claims presigned uploads so they are kept. Call inside the transaction that starts referencing them.
 * Returns false if any key was never presigned, or already expired and was deleted.
 */
export async function claimPendingUploads(tx: Transaction, keys: string[]) {
  const objectKeys = uniqueKeys(keys);
  if (!objectKeys.length) return true;
  try {
    // A savepoint so a partial claim never commits: either every key is claimed or none is.
    await tx.transaction(async (savepoint) => {
      const claimed = await savepoint.delete(r2CleanupQueue).where(and(
        inArray(r2CleanupQueue.objectKey, objectKeys),
        gt(r2CleanupQueue.deleteAfter, sql`now()`),
        // A row a drain has already tried to delete may point at a missing object.
        eq(r2CleanupQueue.attempts, 0),
      )).returning({ objectKey: r2CleanupQueue.objectKey });
      if (claimed.length !== objectKeys.length) throw new UnclaimedUpload();
    });
    return true;
  } catch (error) {
    if (error instanceof UnclaimedUpload) return false;
    throw error;
  }
}

class UnclaimedUpload extends Error {}

/** Keys that are still queued, for example presigned uploads not yet committed. */
export async function pendingObjectKeys(keys: string[]) {
  const objectKeys = uniqueKeys(keys);
  if (!objectKeys.length) return new Set<string>();
  const rows = await database().select({ objectKey: r2CleanupQueue.objectKey }).from(r2CleanupQueue)
    .where(inArray(r2CleanupQueue.objectKey, objectKeys));
  return new Set(rows.map(({ objectKey }) => objectKey));
}

/**
 * Claims content-addressed uploads that other items may already have committed. A key with no
 * queue row was committed earlier and is kept. A key whose row has expired or been attempted fails.
 */
export async function claimSharedUploads(tx: Transaction, keys: string[]) {
  const objectKeys = uniqueKeys(keys);
  if (!objectKeys.length) return true;
  await tx.delete(r2CleanupQueue).where(and(
    inArray(r2CleanupQueue.objectKey, objectKeys), gt(r2CleanupQueue.deleteAfter, sql`now()`), eq(r2CleanupQueue.attempts, 0),
  ));
  const [left] = await tx.select({ total: count() }).from(r2CleanupQueue).where(inArray(r2CleanupQueue.objectKey, objectKeys));
  return left.total === 0;
}

/** Deletes due objects from R2 and removes them from the queue. Failed batches are retried later. */
export async function drainObjectDeletes(limit = 100) {
  let failure: unknown;
  // Rows stay locked while R2 deletes run, so a concurrent claim waits and then sees the key is gone.
  const drained = await database().transaction(async (tx) => {
    const due = await tx.select({ id: r2CleanupQueue.id, objectKey: r2CleanupQueue.objectKey }).from(r2CleanupQueue)
      .where(lte(r2CleanupQueue.deleteAfter, sql`now()`)).orderBy(asc(r2CleanupQueue.deleteAfter)).limit(limit)
      .for("update", { skipLocked: true });
    if (!due.length) return 0;
    const ids = due.map(({ id }) => id);
    try {
      await deleteObjects(due.map(({ objectKey }) => objectKey));
      await tx.delete(r2CleanupQueue).where(inArray(r2CleanupQueue.id, ids));
      return due.length;
    } catch (error) {
      failure = error;
      await tx.update(r2CleanupQueue).set({
        attempts: sql`${r2CleanupQueue.attempts} + 1`,
        lastError: error instanceof Error ? error.message.slice(0, 500) : "Unknown error",
        // Back off up to an hour so a broken credential doesn't retry on every request.
        deleteAfter: sql`now() + least(interval '1 hour', interval '1 minute' * power(2, ${r2CleanupQueue.attempts}))`,
      }).where(inArray(r2CleanupQueue.id, ids));
      return 0;
    }
  });
  if (failure) throw failure;
  return drained;
}

/** Drains due keys in batches until none are left or `maxBatches` is reached. Returns the number deleted. */
export async function drainAllObjectDeletes(maxBatches = 10, batchSize = 100) {
  let total = 0;
  for (let batch = 0; batch < maxBatches; batch++) {
    const drained = await drainObjectDeletes(batchSize);
    total += drained;
    if (drained < batchSize) break;
  }
  return total;
}

/** Best-effort drain for use inside `after()`; failures stay queued. */
export async function drainObjectDeletesQuietly() {
  try {
    await drainAllObjectDeletes();
  } catch {
    console.error("R2 cleanup failed; keys remain queued.");
  }
}
