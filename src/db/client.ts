import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

let client: ReturnType<typeof postgres> | undefined;

export function database() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required.");
  // Opening a connection to a distant database takes seconds (TLS and auth round trips), so idle
  // connections are kept for 10 minutes instead of being reopened after every pause.
  client ??= postgres(url, { max: 5, idle_timeout: 600, connect_timeout: 15, prepare: false });
  return drizzle(client);
}

export async function closeDatabase() {
  if (client) {
    await client.end();
    client = undefined;
  }
}
