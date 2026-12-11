import type { Metadata } from "next";
import { WorkspaceTrash } from "@/components/workspace/workspace-trash";
import { requireAdmin } from "@/lib/admin";

export const metadata: Metadata = { title: "Trash" };

export default async function TrashPage() {
  await requireAdmin();
  return <WorkspaceTrash />;
}
