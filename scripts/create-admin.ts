import { Writable } from "node:stream";
import { createInterface } from "node:readline/promises";
import { loadEnvConfig } from "@next/env";
import { closeDatabase } from "../src/db/client";
import { adminAccountRepository } from "../src/repositories/admin-accounts";
import { maxPasswordLength } from "../src/lib/account-policy";
import { bootstrapAdminSchema } from "../src/validation/account";
import { hashPassword } from "../src/lib/password";

loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

async function readPassword() {
  if (process.stdin.isTTY) {
    const silent = new Writable({ write(_chunk, _encoding, callback) { callback(); } });
    const input = createInterface({ input: process.stdin, output: silent, terminal: true });
    process.stderr.write("Initial admin password: ");
    try {
      return await input.question("");
    } finally {
      input.close();
      process.stderr.write("\n");
    }
  }

  const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
  try {
    for await (const line of input) return line;
  } finally {
    input.close();
  }
  return "";
}

async function createAdmin() {
  const identity = bootstrapAdminSchema.safeParse(process.argv.slice(2));
  if (!identity.success) throw new Error('Usage: npm run db:create-admin -- "Full name" "email@example.com"');
  const [name, email] = identity.data;

  const existing = await adminAccountRepository.findExistingEmail();
  if (existing) {
    if (existing !== email) throw new Error("An admin account already exists.");
    console.log("The admin account already exists.");
    return;
  }

  const password = await readPassword();
  if (password.length < 8 || password.length > maxPasswordLength) throw new Error("Enter an initial password between 8 and 128 characters.");
  const created = await adminAccountRepository.create(name, email, await hashPassword(password));
  if (!created) throw new Error("An admin account was created by another process. Run the command again to check.");
  console.log("The admin account was created.");
}

createAdmin().catch((error: unknown) => {
  console.error(error instanceof Error && !error.cause ? error.message : "Admin account setup failed.");
  process.exitCode = 1;
}).finally(closeDatabase);
