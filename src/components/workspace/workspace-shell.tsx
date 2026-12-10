"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, type ReactNode } from "react";
import { useWorkspaceState, WorkspaceContext } from "@/hooks/use-workspace";
import { uploadPurposes, type TreeJson } from "@/lib/workspace";
import { formatBytes } from "@/lib/workspace-client";
import { FolderTree } from "./folder-tree";
import { QuickSwitcher } from "./quick-switcher";

export function WorkspaceShell({ initialTree, children }: { initialTree: TreeJson; children: ReactNode }) {
  const workspace = useWorkspaceState(initialTree);
  const pathname = usePathname();
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadFolder = useRef<string | null>(null);

  function chooseFile(folderId: string | null) {
    uploadFolder.current = folderId;
    fileInput.current?.click();
  }

  return (
    <WorkspaceContext value={workspace}>
      <div className="workspace">
        <aside className="workspace-sidebar" aria-label="Workspace">
          <QuickSwitcher />
          <nav aria-label="Notes" className="workspace-nav">
            <Link href="/admin/notes" aria-current={pathname === "/admin/notes" ? "page" : undefined}>Home</Link>
          </nav>
          <FolderTree onUpload={chooseFile} />
          <Link className="workspace-trash-link" href="/admin/notes/trash" aria-current={pathname === "/admin/notes/trash" ? "page" : undefined}>
            <Trash2 size={14} aria-hidden />Trash
          </Link>
          {workspace.error && <p className="field-error workspace-error" role="alert">{workspace.error}</p>}
          <input ref={fileInput} type="file" className="sr-only" tabIndex={-1} aria-label="Upload a file to the workspace"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              if (file.size > uploadPurposes.file.maxBytes) {
                workspace.setError(`Choose a file under ${formatBytes(uploadPurposes.file.maxBytes)}.`);
                return;
              }
              void workspace.actions.createItem("file", uploadFolder.current, file.name.slice(0, 160), file);
            }} />
        </aside>
        <div className="workspace-main">{children}</div>
      </div>
    </WorkspaceContext>
  );
}
