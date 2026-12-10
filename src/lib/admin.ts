import "server-only";
import { redirect } from "next/navigation";
import { adminIdentity } from "@/auth";

export async function requireAdmin() {
  const account = await adminIdentity();
  if (!account) redirect("/admin/login");
  return account;
}

export type EditorState = {
  fields?: Record<string, string[] | undefined>;
  error?: string;
};
