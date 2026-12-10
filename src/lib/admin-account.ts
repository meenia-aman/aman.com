import "server-only";
import { adminAccountRepository } from "@/repositories/admin-accounts";
import { signInCredentials } from "@/validation/account";
import { verifyPassword } from "./password";

const attemptWindow = 15 * 60 * 1000;
const retryLimit = 5;

export async function authenticateAdmin(input: unknown) {
  const parsed = signInCredentials.safeParse(input);
  if (!parsed.success) return null;
  const { email, password } = parsed.data;

  return adminAccountRepository.withLoginAttempt(email, async (account) => {
    const elapsed = Date.now() - (account.lastFailedAt?.getTime() ?? 0);
    const attempts = elapsed < attemptWindow ? account.failedAttempts : 0;
    const cooldown = attempts < retryLimit ? 0 : Math.min(60_000, 4000 * 2 ** (attempts - retryLimit));
    if (elapsed < cooldown) return { accepted: false };

    if (!(await verifyPassword(password, account.passwordHash))) {
      return {
        accepted: false,
        failures: { failedAttempts: Math.min(12, attempts + 1), lastFailedAt: new Date() },
      };
    }
    return {
      accepted: true,
      failures: account.failedAttempts ? { failedAttempts: 0, lastFailedAt: null } : undefined,
    };
  });
}
