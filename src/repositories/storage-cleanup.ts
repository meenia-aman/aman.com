import "server-only";
import { asc, inArray, lte, sql } from "drizzle-orm";
import { database } from "@/db/client";
import { r2CleanupQueue } from "@/db/schema";
import { deleteObjects } from "@/lib/storage/r2";

type Transaction = Parameters<Parameters<ReturnType<typeof database>["transaction"]>[0]>[0];

/** Records R2 keys for deletion. Call inside the transaction that stops referencing them. */
export async function enqueueObjectDeletes(tx: Transaction, keys: (string | null | undefined)[]) {
  const objectKeys = [...new Set(keys.filter((key): key is string => Boolean(key)))];
  if (!objectKeys.length) return;
  await tx.insert(r2CleanupQueue).values(objectKeys.map((objectKey) => ({ objectKey }))).onConflictDoNothing();
}

/** Deletes due objects from R2 and removes them from the queue. Failed batches are retried later. */
export async function drainObjectDeletes(limit = 100) {
  const db = database();
  const due = await db.select({ id: r2CleanupQueue.id, objectKey: r2CleanupQueue.objectKey }).from(r2CleanupQueue)
    .where(lte(r2CleanupQueue.deleteAfter, new Date())).orderBy(asc(r2CleanupQueue.deleteAfter)).limit(limit);
  if (!due.length) return 0;
  const ids = due.map(({ id }) => id);
  try {
    await deleteObjects(due.map(({ objectKey }) => objectKey));
    await db.delete(r2CleanupQueue).where(inArray(r2CleanupQueue.id, ids));
    return due.length;
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 500) : "Unknown error";
    await db.update(r2CleanupQueue).set({
      attempts: sql`${r2CleanupQueue.attempts} + 1`,
      lastError: message,
      // Back off up to an hour so a broken credential doesn't retry on every request.
      deleteAfter: sql`now() + least(interval '1 hour', interval '1 minute' * power(2, ${r2CleanupQueue.attempts}))`,
    }).where(inArray(r2CleanupQueue.id, ids));
    throw error;
  }
}

/** Best-effort drain for use inside `after()`; failures stay queued. */
export async function drainObjectDeletesQuietly() {
  try {
    await drainObjectDeletes();
  } catch {
    console.error("R2 cleanup failed; keys remain queued.");
  }
}
