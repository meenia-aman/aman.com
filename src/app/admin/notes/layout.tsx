import type { Metadata } from "next";
import { AdminContentNav } from "@/components/admin-content-nav";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { requireAdmin } from "@/lib/admin";
import type { TreeJson } from "@/lib/workspace";
import { workspaceRepository } from "@/repositories/workspace";

export const metadata: Metadata = { title: "Notes" };

export default async function NotesLayout({ children }: LayoutProps<"/admin/notes">) {
  await requireAdmin();
  // Round-trip through JSON so the client receives the same shape as the tree API.
  const tree = JSON.parse(JSON.stringify(await workspaceRepository.tree())) as TreeJson;
  return (
    <>
      <AdminContentNav current="notes" />
      <WorkspaceShell initialTree={tree}>{children}</WorkspaceShell>
    </>
  );
}
