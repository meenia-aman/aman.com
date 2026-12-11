"use client";

import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";

export type WorkspaceLayout = { fullscreen: boolean; sidebarHidden: boolean };

const drawerQuery = "(width < 860px)";

function subscribeToDrawerQuery(onChange: () => void) {
  const media = window.matchMedia(drawerQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function useWorkspaceLayout(initial: WorkspaceLayout, pathname: string) {
  const [layout, setLayout] = useState(initial);
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const isMobile = useSyncExternalStore(
    subscribeToDrawerQuery,
    () => window.matchMedia(drawerQuery).matches,
    () => false,
  );
  const drawerOpen = isMobile && drawerPath === pathname;

  // Forget the open drawer after navigation or resizing to the desktop layout.
  if (drawerPath !== null && (!isMobile || drawerPath !== pathname)) setDrawerPath(null);

  function update(next: WorkspaceLayout) {
    setLayout(next);
    const value = `${Number(next.fullscreen)}${Number(next.sidebarHidden)}`;
    document.cookie = `workspace-layout=${value}; Path=/admin/notes; Max-Age=31536000; SameSite=Lax`;
  }

  function toggleFullscreen() {
    update({ ...layout, fullscreen: !layout.fullscreen });
  }

  function closeDrawer() {
    setDrawerPath(null);
  }

  function toggleSidebar() {
    if (isMobile) setDrawerPath(drawerOpen ? null : pathname);
    else update({ ...layout, sidebarHidden: !layout.sidebarHidden });
  }

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing) return;
    const mod = event.metaKey || event.ctrlKey;
    const fullscreenKey = mod && event.altKey && event.shiftKey && event.code === "KeyF";
    const sidebarKey = mod && !event.altKey && !event.shiftKey && event.key === "\\";
    const closeKey = drawerOpen && event.key === "Escape";
    if (!(fullscreenKey || sidebarKey || closeKey) || document.querySelector("dialog:modal")) return;

    event.preventDefault();
    if (event.repeat) return;
    if (fullscreenKey) toggleFullscreen();
    else if (sidebarKey) toggleSidebar();
    else closeDrawer();
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => onShortcut(event);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return { ...layout, isMobile, drawerOpen, toggleFullscreen, toggleSidebar, closeDrawer };
}
