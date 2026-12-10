// Copies legacy article_media bytes from Postgres to R2 and records the keys.
// Idempotent and non-destructive: the legacy columns are kept until a later cleanup migration.
// Run: npm run media:backfill [-- --dry-run]
import { loadEnvConfig } from "@next/env";
import { and, eq, isNotNull, isNull, or } from "drizzle-orm";

loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

const dryRun = process.argv.includes("--dry-run");

async function verified(r2: typeof import("../src/lib/storage/r2"), key: string, expected: number) {
  const head = await r2.headObject(key);
  if (head?.byteSize !== expected) throw new Error(`${key}: expected ${expected} bytes, R2 has ${head?.byteSize ?? "nothing"}`);
}

async function backfill() {
  const { database, closeDatabase } = await import("../src/db/client");
  const { articleMedia } = await import("../src/db/schema");
  const keys = await import("../src/lib/storage/keys");
  const r2 = await import("../src/lib/storage/r2");
  const db = database();

  try {
    const pending = await db.select({ id: articleMedia.id, entryId: articleMedia.entryId }).from(articleMedia).where(or(
      and(isNull(articleMedia.imageKey), isNotNull(articleMedia.image)),
      and(isNull(articleMedia.sceneKey), isNotNull(articleMedia.scene)),
    ));
    console.log(`${pending.length} row(s) to migrate${dryRun ? " (dry run)" : ""}.`);

    let migrated = 0;
    for (const { id, entryId } of pending) {
      // Load one row at a time so large images are never all in memory.
      const [row] = await db.select({
        image: articleMedia.image, imageKey: articleMedia.imageKey, scene: articleMedia.scene, sceneKey: articleMedia.sceneKey,
      }).from(articleMedia).where(eq(articleMedia.id, id));
      if (!row) continue;

      const update: Partial<typeof articleMedia.$inferInsert> = {};
      if (!row.imageKey && row.image) {
        const key = keys.mediaImageKey(entryId, id);
        if (!dryRun) {
          await r2.putObject(key, row.image, keys.mediaImageType);
          await verified(r2, key, row.image.byteLength);
        }
        Object.assign(update, { imageKey: key, imageBytes: row.image.byteLength });
      }
      if (!row.sceneKey && row.scene) {
        const key = keys.mediaSceneKey(entryId, id);
        const size = Buffer.byteLength(row.scene);
        if (!dryRun) {
          await r2.putObject(key, row.scene, keys.sceneType);
          await verified(r2, key, size);
        }
        Object.assign(update, { sceneKey: key, sceneBytes: size });
      }

      console.log(`${dryRun ? "would migrate" : "migrated"} ${id}: ${[update.imageKey && `image ${update.imageBytes} B`, update.sceneKey && `scene ${update.sceneBytes} B`].filter(Boolean).join(", ")}`);
      if (!dryRun) await db.update(articleMedia).set(update).where(eq(articleMedia.id, id));
      migrated += 1;
    }

    const remaining = dryRun ? pending.length : await db.$count(articleMedia, or(
      and(isNull(articleMedia.imageKey), isNotNull(articleMedia.image)),
      and(isNull(articleMedia.sceneKey), isNotNull(articleMedia.scene)),
    ));
    console.log(`\nDone. ${migrated} row(s) ${dryRun ? "checked" : "migrated"}, ${remaining} row(s) still without R2 keys.`);
  } finally {
    await closeDatabase();
  }
}

backfill().catch((error) => {
  console.error("\nBackfill failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
