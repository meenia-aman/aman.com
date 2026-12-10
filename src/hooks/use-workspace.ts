"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { itemPath, patchItem, workspaceApi } from "@/lib/workspace-client";
import type { FolderJson, ItemJson, TreeJson, WorkspaceItemKind } from "@/lib/workspace";

const expandedKey = "workspace:expanded";
const defaultTitles: Record<WorkspaceItemKind, string> = { note: "Untitled note", canvas: "Untitled canvas", file: "Untitled file" };

export type Workspace = ReturnType<typeof useWorkspaceState>;
export const WorkspaceContext = createContext<Workspace | null>(null);

export function useWorkspace() {
  const workspace = useContext(WorkspaceContext);
  if (!workspace) throw new Error("useWorkspace must be used inside the notes workspace.");
  return workspace;
}

/** Folder ids from the root down to `folderId`. */
export function folderPath(folders: Map<string, FolderJson>, folderId: string | null) {
  const path: FolderJson[] = [];
  for (let id = folderId; id && path.length < 64;) {
    const folder = folders.get(id);
    if (!folder) break;
    path.unshift(folder);
    id = folder.parentId;
  }
  return path;
}

export function useWorkspaceState(initialTree: TreeJson) {
  const router = useRouter();
  const [tree, setTree] = useState(initialTree);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState("");
  // The version this tab last saved for each item. Other tabs' saves surface as 409 conflicts.
  const versions = useRef(new Map(initialTree.items.map((item) => [item.id, item.version])));
  // Files chosen in the sidebar, uploaded by the file view once it opens.
  const pendingFiles = useRef(new Map<string, File>());

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(expandedKey) ?? "[]");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after hydration.
      if (Array.isArray(saved)) setExpanded(new Set(saved.filter((id) => typeof id === "string")));
    } catch {
      localStorage.removeItem(expandedKey);
    }
  }, []);

  const folders = useMemo(() => new Map(tree.folders.map((folder) => [folder.id, folder])), [tree.folders]);
  const items = useMemo(() => new Map(tree.items.map((item) => [item.id, item])), [tree.items]);

  const refresh = useCallback(async () => {
    const next = await workspaceApi<TreeJson>("/api/admin/workspace/tree");
    for (const item of next.items) if (!versions.current.has(item.id)) versions.current.set(item.id, item.version);
    setTree(next);
  }, []);

  const toggle = useCallback((id: string, open?: boolean) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (open ?? !next.has(id)) next.add(id);
      else next.delete(id);
      localStorage.setItem(expandedKey, JSON.stringify([...next]));
      return next;
    });
  }, []);

  /** Runs a mutation, refreshes the tree, and reports failures in the sidebar. */
  const run = useCallback(async <T,>(action: () => Promise<T>): Promise<T | undefined> => {
    setError("");
    try {
      const result = await action();
      await refresh();
      return result;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The change could not be saved.");
      return undefined;
    }
  }, [refresh]);

  const version = useCallback((id: string) => versions.current.get(id) ?? items.get(id)?.version ?? 1, [items]);

  // Saves to one item run one at a time, so a rename and an autosave from this tab never conflict.
  const queues = useRef(new Map<string, Promise<unknown>>());
  const updateItem = useCallback((id: string, patch: Record<string, unknown>) => {
    const run = async () => {
      const saved = await patchItem(id, { ...patch, version: version(id) });
      versions.current.set(id, saved.version);
      return saved;
    };
    const next = (queues.current.get(id) ?? Promise.resolve()).then(run, run);
    queues.current.set(id, next.catch(() => undefined));
    return next;
  }, [version]);

  const actions = useMemo(() => ({
    createFolder: (name: string, parentId: string | null) => run(async () => {
      const folder = await workspaceApi<FolderJson>("/api/admin/workspace/folders", "POST", { name, parentId });
      if (parentId) toggle(parentId, true);
      return folder;
    }),
    updateFolder: (id: string, patch: { name?: string; parentId?: string | null; archived?: boolean }) =>
      run(() => workspaceApi<FolderJson>(`/api/admin/workspace/folders/${id}`, "PATCH", patch)),
    purgeFolder: (id: string) => run(() => workspaceApi(`/api/admin/workspace/folders/${id}`, "DELETE")),
    createItem: (kind: WorkspaceItemKind, folderId: string | null, title = defaultTitles[kind], file?: File) => run(async () => {
      const item = await workspaceApi<ItemJson>("/api/admin/workspace/items", "POST", {
        kind, title, folderId, fileName: file && file.name.replace(/["\\/\r\n\t]/g, "_").slice(0, 200),
      });
      versions.current.set(item.id, item.version);
      if (file) pendingFiles.current.set(item.id, file);
      if (folderId) toggle(folderId, true);
      router.push(itemPath(item.id));
      return item;
    }),
    updateItem: (id: string, patch: Record<string, unknown>) => run(() => updateItem(id, patch)),
    purgeItem: (id: string) => run(() => workspaceApi(`/api/admin/workspace/items/${id}?version=${version(id)}`, "DELETE")),
  }), [run, toggle, router, updateItem, version]);

  return {
    tree, folders, items, expanded, toggle, error, setError, refresh, actions,
    /** Saves without touching sidebar state, for editors that report their own errors. */
    saveItem: updateItem,
    version,
    setVersion: (id: string, value: number) => versions.current.set(id, value),
    takePendingFile: (id: string) => {
      const file = pendingFiles.current.get(id);
      pendingFiles.current.delete(id);
      return file;
    },
  };
}
