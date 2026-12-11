// Deletes due R2 objects from r2_cleanup_queue: abandoned uploads, replaced revisions,
// and purged items. Safe to run on a schedule. Run: npm run r2:cleanup
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

async function drain() {
  const { closeDatabase } = await import("../src/db/client");
  const { drainAllObjectDeletes } = await import("../src/repositories/storage-cleanup");
  try {
    console.log(`Deleted ${await drainAllObjectDeletes(1000)} R2 object(s).`);
  } finally {
    await closeDatabase();
  }
}

drain().catch((error) => {
  console.error("R2 cleanup failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
