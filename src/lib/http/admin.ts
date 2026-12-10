import "server-only";
import { isAdmin } from "@/auth";
import { apiError, emptyNotFound } from "./route";

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const configured = process.env.AUTH_URL;
  if (!configured || !origin) return false;
  try {
    return origin === new URL(configured).origin;
  } catch {
    return false;
  }
}

export async function authorizeAdminRead() {
  if (!(await isAdmin())) return emptyNotFound();
}

export async function authorizeAdminWrite(request: Request) {
  if (!sameOrigin(request) || !(await isAdmin())) return apiError("Access denied.", 403);
}
