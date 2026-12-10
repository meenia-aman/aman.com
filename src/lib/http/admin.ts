import "server-only";
import { isAdmin } from "@/auth";
import { apiError, emptyNotFound } from "./route";

function hostFrom(value: string | null | undefined) {
  if (!value) return null;
  const trimmed = value.split(",")[0]?.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed.includes("://") ? trimmed : `http://${trimmed}`).host;
  } catch {
    return null;
  }
}

function canonicalHost(value: string | null | undefined) {
  const host = hostFrom(value)?.toLowerCase().replace(/:(80|443)$/, "");
  if (!host) return null;
  const at = host.lastIndexOf(":");
  const hostname = at > 0 ? host.slice(0, at) : host;
  const loopback = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(hostname);
  return loopback ? `loopback${at > 0 ? host.slice(at) : ""}` : host;
}

// request.url's host is unreliable (Next normalizes it to localhost in dev,
// and proxies can rewrite it), so compare Origin against the real Host headers.
function sameOrigin(request: Request) {
  const expected = canonicalHost(request.headers.get("origin"));
  if (!expected) return false;
  return [
    request.headers.get("host"),
    request.headers.get("x-forwarded-host"),
    request.url,
    process.env.AUTH_URL,
    process.env.SITE_URL,
  ].some((candidate) => canonicalHost(candidate) === expected);
}

export async function authorizeAdminRead() {
  if (!(await isAdmin())) return emptyNotFound();
}

export async function authorizeAdminWrite(request: Request) {
  const originOk = sameOrigin(request);
  const adminOk = originOk && (await isAdmin());
  if (!originOk || !adminOk) {
    console.warn("Admin write denied.", JSON.stringify({ originOk, adminOk, origin: request.headers.get("origin") }));
    return apiError("Access denied.", 403);
  }
}
