import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense, type ReactNode } from "react";
import { AdminContentNav } from "@/components/admin-content-nav";
import { WorkspaceSkeleton } from "@/components/workspace/skeleton";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import type { WorkspaceLayout } from "@/hooks/use-workspace-layout";
import { requireAdmin } from "@/lib/admin";
import type { TreeJson } from "@/lib/workspace";
import { workspaceRepository } from "@/repositories/workspace";

export const metadata: Metadata = { title: "Notes" };

/** The shell, once the folder tree has loaded. */
async function LoadedWorkspace({ initialLayout, children }: { initialLayout: WorkspaceLayout; children: ReactNode }) {
  // Round-trip through JSON so the client receives the same shape as the tree API.
  const tree = JSON.parse(JSON.stringify(await workspaceRepository.tree())) as TreeJson;
  return <WorkspaceShell initialTree={tree} initialLayout={initialLayout}>{children}</WorkspaceShell>;
}

export default async function NotesLayout({ children }: LayoutProps<"/admin/notes">) {
  await requireAdmin();
  const value = (await cookies()).get("workspace-layout")?.value;
  const [, fullscreen, sidebarHidden] = /^([01])([01])$/.exec(value ?? "") ?? [];
  const initialLayout = { fullscreen: fullscreen === "1", sidebarHidden: sidebarHidden === "1" };
  return (
    <>
      <AdminContentNav current="notes" />
      {/* The tree query can take a few seconds, so the page streams a skeleton of the whole workspace first. */}
      <Suspense fallback={<WorkspaceSkeleton {...initialLayout} />}>
        <LoadedWorkspace initialLayout={initialLayout}>{children}</LoadedWorkspace>
      </Suspense>
    </>
  );
}
