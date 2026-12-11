"use client";

import { Maximize2, Minimize2, PanelLeftClose, PanelLeftOpen, Trash2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { useWorkspaceLayout, type WorkspaceLayout } from "@/hooks/use-workspace-layout";
import { useWorkspaceState, WorkspaceContext } from "@/hooks/use-workspace";
import { uploadPurposes, type TreeJson } from "@/lib/workspace";
import { formatBytes } from "@/lib/workspace-client";
import { Button } from "../ui/button";
import { FolderTree } from "./folder-tree";
import { QuickSwitcher } from "./quick-switcher";


export function WorkspaceShell({ initialTree, initialLayout, children }: {
  initialTree: TreeJson; initialLayout: WorkspaceLayout; children: ReactNode;
}) {
  const workspace = useWorkspaceState(initialTree);
  const pathname = usePathname();
  const { fullscreen, sidebarHidden, isMobile, drawerOpen, toggleFullscreen, toggleSidebar, closeDrawer } = useWorkspaceLayout(initialLayout, pathname);
  const sidebarId = useId();
  const main = useRef<HTMLDivElement>(null);
  const showSidebar = useRef<HTMLButtonElement>(null);
  const hideSidebar = useRef<HTMLButtonElement>(null);
  const wasDrawerOpen = useRef(false);
  const focusSidebarToggle = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadFolder = useRef<string | null>(null);

  useEffect(() => {
    if (drawerOpen || wasDrawerOpen.current || focusSidebarToggle.current) {
      const target = (isMobile ? drawerOpen : !sidebarHidden) ? hideSidebar : showSidebar;
      target.current?.focus({ preventScroll: true });
    }
    wasDrawerOpen.current = drawerOpen;
    focusSidebarToggle.current = false;
  }, [drawerOpen, isMobile, sidebarHidden]);

  useEffect(() => {
    if (main.current) main.current.scrollTop = 0;
  }, [pathname]);

  function onSidebarToggle() {
    focusSidebarToggle.current = true;
    toggleSidebar();
  }

  function chooseFile(folderId: string | null) {
    if (workspace.creation) return;
    uploadFolder.current = folderId;
    fileInput.current?.click();
  }

  const fullscreenLabel = fullscreen ? "Exit full screen" : "Enter full screen";
  const fullscreenButton = (
    <Button type="button" variant="ghost" size="icon" aria-label={fullscreenLabel}
      aria-keyshortcuts="Meta+Alt+Shift+F Control+Alt+Shift+F" title={`${fullscreenLabel} (Cmd/Ctrl+Alt+Shift+F)`} onClick={toggleFullscreen}>
      {fullscreen ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
    </Button>
  );

  return (
    <WorkspaceContext value={workspace}>
      <QuickSwitcher>
        {(searchTrigger) => (
          <div className="workspace" data-fullscreen={fullscreen || undefined}
            data-sidebar-hidden={sidebarHidden || undefined} data-drawer-open={drawerOpen || undefined}>
            {drawerOpen && <button className="workspace-backdrop" type="button" tabIndex={-1} aria-label="Close sidebar" onClick={closeDrawer} />}
            <aside id={sidebarId} className="workspace-sidebar" aria-label="Workspace">
              <div className="workspace-sidebar-header">
                <Button ref={hideSidebar} type="button" variant="ghost" size="icon" aria-label="Hide sidebar"
                  aria-controls={sidebarId} aria-expanded={true} aria-keyshortcuts="Meta+\ Control+\"
                  title="Hide sidebar (Cmd/Ctrl+\)" onClick={onSidebarToggle}><PanelLeftClose aria-hidden /></Button>
                {fullscreenButton}
              </div>
              {searchTrigger}
              <nav aria-label="Notes" className="workspace-nav">
                <Link href="/admin/notes" aria-current={pathname === "/admin/notes" ? "page" : undefined} onNavigate={closeDrawer}>Home</Link>
              </nav>
              {workspace.error && (
                <div className="workspace-load-error workspace-error">
                  <p className="field-error" role="alert">{workspace.error.message}</p>
                  {workspace.error.retry && <Button type="button" variant="outline" size="sm" onClick={workspace.error.retry}>{workspace.error.refreshOnly ? "Refresh" : "Retry"}</Button>}
                  <Button type="button" variant="ghost" size="sm" onClick={() => workspace.setError(null)}>Dismiss</Button>
                </div>
              )}
              {workspace.refreshError && !workspace.refreshing && (
                <div className="workspace-load-error workspace-error">
                  <p className="field-error" role="alert">Workspace refresh failed. {workspace.refreshError}</p>
                  <Button type="button" variant="outline" size="sm" onClick={() => void workspace.refresh()}>Retry</Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => workspace.setRefreshError("")}>Dismiss</Button>
                </div>
              )}
              <FolderTree onUpload={chooseFile} onNavigate={closeDrawer} />
              <Link className="workspace-trash-link" href="/admin/notes/trash" aria-current={pathname === "/admin/notes/trash" ? "page" : undefined} onNavigate={closeDrawer}>
                <Trash2 size={14} aria-hidden />Trash
              </Link>
              <input ref={fileInput} type="file" className="sr-only" tabIndex={-1} disabled={Boolean(workspace.creation)} aria-label="Upload a file to the workspace"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  if (file.size > uploadPurposes.file.maxBytes) {
                    workspace.setError({ message: `Choose a file under ${formatBytes(uploadPurposes.file.maxBytes)}.` });
                    return;
                  }
                  void workspace.actions.createItem("file", uploadFolder.current, file.name.slice(0, 160), file);
                }} />
            </aside>
            <div className="workspace-pane" inert={drawerOpen}>
              <div className="workspace-toolbar">
                <Button ref={showSidebar} type="button" variant="ghost" size="icon" aria-label="Show sidebar"
                  aria-controls={sidebarId} aria-expanded={false} aria-keyshortcuts="Meta+\ Control+\"
                  title="Show sidebar (Cmd/Ctrl+\)" onClick={onSidebarToggle}><PanelLeftOpen aria-hidden /></Button>
                {fullscreenButton}
              </div>
              <div ref={main} className="workspace-main">{children}</div>
            </div>
          </div>
        )}
      </QuickSwitcher>
    </WorkspaceContext>
  );
}
