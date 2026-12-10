import "server-only";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authenticateAdmin } from "@/lib/admin-account";
import { adminAccountRepository } from "@/repositories/admin-accounts";
import { uuidSchema } from "@/validation/common";

declare module "next-auth" {
  interface User {
    sessionVersion?: number;
  }

  interface Session {
    sessionVersion?: number;
  }
}

export function authReady() {
  const { DATABASE_URL, AUTH_SECRET, AUTH_URL } = process.env;
  if (!DATABASE_URL || !AUTH_SECRET || AUTH_SECRET.length < 32 || !AUTH_URL) return false;
  try {
    const url = new URL(AUTH_URL);
    return (url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) &&
      url.pathname === "/" && !url.username && !url.password && !url.search && !url.hash;
  } catch {
    return false;
  }
}

export const { auth, handlers, signIn, signOut } = NextAuth({
  providers: [Credentials({
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    authorize(credentials) {
      return authReady() ? authenticateAdmin(credentials) : null;
    },
  })],
  pages: { signIn: "/admin/login", error: "/admin/login" },
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
  callbacks: {
    async jwt({ token, user }) {
      if (user?.id && typeof user.sessionVersion === "number") {
        token.sub = user.id;
        token.adminSessionVersion = user.sessionVersion;
        return token;
      }
      if (!authReady() || !uuidSchema.safeParse(token.sub).success || !token.sub || typeof token.adminSessionVersion !== "number") return null;
      return (await adminAccountRepository.findActive(token.sub, token.adminSessionVersion)) ? token : null;
    },
    session({ session, token }) {
      if (token.sub && typeof token.adminSessionVersion === "number") {
        session.user.id = token.sub;
        session.sessionVersion = token.adminSessionVersion;
      }
      return session;
    },
  },
});

export async function adminIdentity() {
  if (!authReady()) return null;
  const session = await auth();
  if (!session?.user?.id || !session.user.email || typeof session.sessionVersion !== "number") return null;
  return { id: session.user.id, email: session.user.email, name: session.user.name, sessionVersion: session.sessionVersion };
}

export async function isAdmin() {
  return Boolean(await adminIdentity());
}
