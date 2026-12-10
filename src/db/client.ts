import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

let client: ReturnType<typeof postgres> | undefined;

export function database() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required.");
  client ??= postgres(url, { max: 5, idle_timeout: 20, connect_timeout: 10, prepare: false });
  return drizzle(client);
}

export async function closeDatabase() {
  if (client) {
    await client.end();
    client = undefined;
  }
}
