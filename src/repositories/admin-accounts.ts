import { and, eq, sql } from "drizzle-orm";
import { database } from "../db/client";
import { adminAccounts } from "../db/schema";

type Identity = { id: string; name: string; email: string; sessionVersion: number };
type FailedAttempts = { failedAttempts: number; lastFailedAt: Date | null };
type LockedAccount = Identity & FailedAttempts & { passwordHash: string };
type LoginDecision = { accepted: boolean; failures?: FailedAttempts };

export interface AdminAccountRepository {
  findActive(id: string, sessionVersion: number): Promise<Identity | undefined>;
  withLoginAttempt(email: string, verify: (account: LockedAccount) => Promise<LoginDecision>): Promise<Identity | null>;
  updatePassword(id: string, sessionVersion: number, passwordHash: string): Promise<boolean>;
  findExistingEmail(): Promise<string | undefined>;
  create(name: string, email: string, passwordHash: string): Promise<boolean>;
}

const identityColumns = {
  id: adminAccounts.id,
  name: adminAccounts.name,
  email: adminAccounts.email,
  sessionVersion: adminAccounts.sessionVersion,
};

export const adminAccountRepository: AdminAccountRepository = {
  async findActive(id, sessionVersion) {
    const [account] = await database().select(identityColumns).from(adminAccounts).where(and(
      eq(adminAccounts.id, id), eq(adminAccounts.sessionVersion, sessionVersion),
    ));
    return account;
  },

  withLoginAttempt(email, verify) {
    return database().transaction(async (tx) => {
      const [account] = await tx.select({
        ...identityColumns, passwordHash: adminAccounts.passwordHash,
        failedAttempts: adminAccounts.failedAttempts, lastFailedAt: adminAccounts.lastFailedAt,
      }).from(adminAccounts).where(eq(adminAccounts.email, email)).for("update");
      if (!account) return null;

      const { accepted, failures } = await verify(account);
      if (failures) await tx.update(adminAccounts).set(failures).where(eq(adminAccounts.id, account.id));
      return accepted
        ? { id: account.id, name: account.name, email: account.email, sessionVersion: account.sessionVersion }
        : null;
    });
  },

  async updatePassword(id, sessionVersion, passwordHash) {
    const [account] = await database().update(adminAccounts).set({
      passwordHash, sessionVersion: sql`${adminAccounts.sessionVersion} + 1`, failedAttempts: 0, lastFailedAt: null,
    }).where(and(eq(adminAccounts.id, id), eq(adminAccounts.sessionVersion, sessionVersion)))
      .returning({ id: adminAccounts.id });
    return Boolean(account);
  },

  async findExistingEmail() {
    const [account] = await database().select({ email: adminAccounts.email }).from(adminAccounts);
    return account?.email;
  },

  async create(name, email, passwordHash) {
    const [account] = await database().insert(adminAccounts).values({ name, email, passwordHash })
      .onConflictDoNothing().returning({ id: adminAccounts.id });
    return Boolean(account);
  },
};
