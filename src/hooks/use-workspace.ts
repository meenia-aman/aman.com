"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { isAbortError, isNetworkError, itemPath, patchItem, workspaceApi, WorkspaceApiError } from "@/lib/workspace-client";
import type { FolderJson, ItemJson, ItemSummaryJson, TreeJson, WorkspaceItemKind } from "@/lib/workspace";
import { workspaceRequestMessage } from "@/lib/workspace-request-error";

const expandedKey = "workspace:expanded";
export const defaultTitles: Record<WorkspaceItemKind | "folder", string> = {
  note: "Untitled note", canvas: "Untitled canvas", file: "Untitled file", folder: "Untitled folder",
};

type Creation = { kind: WorkspaceItemKind | "folder"; folderId: string | null };
export type WorkspaceFailure = { message: string; retry?: () => void; refreshOnly?: boolean };
type MutationOptions = { onError?: (error: WorkspaceFailure) => void; skipRefresh?: boolean };

async function purge(path: string) {
  try {
    await workspaceApi(path, "DELETE");
  } catch (failure) {
    // A retried delete might find that the first request already removed the item.
    if (!(failure instanceof WorkspaceApiError && failure.status === 404)) throw failure;
  }
  return true;
}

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
  const [error, setError] = useState<WorkspaceFailure | null>(null);
  const [refreshError, setRefreshError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const refreshSequence = useRef(0);
  const [creation, setCreation] = useState<Creation | null>(null);
  const creating = useRef(false);
  // The version this tab last saved for each item. Other tabs' saves surface as 409 conflicts.
  const versions = useRef(new Map(initialTree.items.map((item) => [item.id, item.version])));
  // Files chosen in the sidebar, uploaded by the file view once it opens.
  const pendingFiles = useRef(new Map<string, File>());

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(expandedKey) ?? "[]");
      if (Array.isArray(saved)) setExpanded(new Set(saved.filter((id) => typeof id === "string")));
    } catch {
      localStorage.removeItem(expandedKey);
    }
  }, []);

  const folders = useMemo(() => new Map(tree.folders.map((folder) => [folder.id, folder])), [tree.folders]);
  const items = useMemo(() => new Map(tree.items.map((item) => [item.id, item])), [tree.items]);

  // Only the newest tree request matters, so starting one cancels any still in flight.
  const refreshRequest = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    const sequence = ++refreshSequence.current;
    refreshRequest.current?.abort();
    const controller = new AbortController();
    refreshRequest.current = controller;
    setRefreshing(true);
    try {
      const next = await workspaceApi<TreeJson>("/api/admin/workspace/tree", "GET", undefined, { signal: controller.signal });
      if (sequence !== refreshSequence.current) return;
      for (const item of next.items) if (!versions.current.has(item.id)) versions.current.set(item.id, item.version);
      setTree(next);
      setRefreshError("");
    } catch (failure) {
      if (sequence === refreshSequence.current && !isAbortError(failure)) setRefreshError(workspaceRequestMessage(failure, "The workspace could not be refreshed."));
    } finally {
      if (sequence === refreshSequence.current) {
        setRefreshing(false);
        refreshRequest.current = null;
      }
    }
  }, []);

  /**
   * Puts a saved item into the sidebar tree from the save's own response, so edits like tags,
   * renames, pins, and autosaves don't refetch the whole workspace.
   */
  const applyItem = useCallback((saved: ItemJson) => {
    setTree((current) => {
      const others = current.items.filter(({ id }) => id !== saved.id);
      if (saved.archivedAt) return { ...current, items: others };
      const summary: ItemSummaryJson = {
        id: saved.id, folderId: saved.folderId, kind: saved.kind, title: saved.title, pinned: saved.pinned,
        sortOrder: saved.sortOrder, version: saved.version, hasPreview: saved.hasPreview, updatedAt: saved.updatedAt,
      };
      const index = current.items.findIndex(({ id }) => id === saved.id);
      if (index < 0) return { ...current, items: [...current.items, summary] };
      const items = [...current.items];
      items[index] = summary;
      return { ...current, items };
    });
  }, []);

  const rememberItem = useCallback((item: ItemJson) => {
    versions.current.set(item.id, Math.max(item.version, versions.current.get(item.id) ?? 0));
    setTree((current) => current.items.some(({ id }) => id === item.id) ? current : { ...current, items: [...current.items, item] });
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
  const run = useCallback(async function run<T>(action: () => Promise<T>, options: MutationOptions = {}): Promise<T | undefined> {
    if (!options.onError) setError(null);
    let result: T;
    try {
      result = await action();
    } catch (failure) {
      const retry = () => void run(action, options);
      (options.onError ?? setError)({ message: workspaceRequestMessage(failure, "The change could not be saved."), retry });
      return undefined;
    }
    if (!options.skipRefresh) await refresh();
    return result;
  }, [refresh]);

  const create = useCallback(async function create<T>(pending: Creation, action: () => Promise<T>, options: MutationOptions = {}): Promise<T | undefined> {
    if (creating.current) return undefined;
    creating.current = true;
    setCreation(pending);
    if (!options.onError) setError(null);
    try {
      if (pending.folderId) toggle(pending.folderId, true);
      const result = await action();
      void refresh();
      return result;
    } catch (failure) {
      const unconfirmed = pending.kind !== "folder" && isNetworkError(failure);
      // A dropped response can hide a successful create. Check the tree before repeating it.
      const retry = unconfirmed ? () => { setError(null); void refresh(); } : () => void create(pending, action, options);
      const message = unconfirmed ? "The connection dropped before creation was confirmed. Refresh the workspace to check for the new item."
        : workspaceRequestMessage(failure, "The item could not be created.");
      (options.onError ?? setError)({ message, retry, refreshOnly: unconfirmed });
      return undefined;
    } finally {
      creating.current = false;
      setCreation(null);
    }
  }, [refresh, toggle]);

  const version = useCallback((id: string) => versions.current.get(id) ?? items.get(id)?.version ?? 1, [items]);

  // Saves to one item run one at a time, so a rename and an autosave from this tab never conflict.
  const queues = useRef(new Map<string, Promise<unknown>>());
  const updateItem = useCallback((id: string, patch: Record<string, unknown>) => {
    const run = async () => {
      const saved = await patchItem(id, { ...patch, version: version(id) });
      versions.current.set(id, saved.version);
      applyItem(saved);
      return saved;
    };
    const next = (queues.current.get(id) ?? Promise.resolve()).then(run, run);
    queues.current.set(id, next.catch(() => undefined));
    return next;
  }, [version, applyItem]);

  const actions = useMemo(() => ({
    createFolder: (name: string, parentId: string | null, options?: MutationOptions) => create({ kind: "folder", folderId: parentId }, async () => {
      const folder = await workspaceApi<FolderJson>("/api/admin/workspace/folders", "POST", { name, parentId });
      setTree((current) => current.folders.some(({ id }) => id === folder.id) ? current : { ...current, folders: [...current.folders, folder] });
      return folder;
    }, options),
    updateFolder: (id: string, patch: { name?: string; parentId?: string | null; archived?: boolean }, options?: MutationOptions) =>
      run(() => workspaceApi<FolderJson>(`/api/admin/workspace/folders/${id}`, "PATCH", patch), options),
    purgeFolder: (id: string, options?: MutationOptions) => run(() => purge(`/api/admin/workspace/folders/${id}`), options),
    createItem: (kind: WorkspaceItemKind, folderId: string | null, title = defaultTitles[kind], file?: File, options?: MutationOptions) => create({ kind, folderId }, async () => {
      const item = await workspaceApi<ItemJson>("/api/admin/workspace/items", "POST", {
        kind, title, folderId, fileName: file && file.name.replace(/["\\/\r\n\t]/g, "_").slice(0, 200),
      });
      rememberItem(item);
      if (file) pendingFiles.current.set(item.id, file);
      router.push(itemPath(item.id));
      return item;
    }, options),
    // The save's response updates the tree, so no refetch.
    updateItem: (id: string, patch: Record<string, unknown>, options?: MutationOptions) => run(() => updateItem(id, patch), { ...options, skipRefresh: true }),
    purgeItem: (id: string, options?: MutationOptions) => run(() => purge(`/api/admin/workspace/items/${id}?version=${version(id)}`), options),
  }), [create, rememberItem, router, run, updateItem, version]);

  return {
    tree, folders, items, expanded, toggle, creation, error, setError, refresh, refreshing, refreshError, setRefreshError, actions, rememberItem,
    /** Saves without touching sidebar state, for editors that report their own errors. */
    saveItem: updateItem,
    version,
    // Versions only move forward, so a stale read never undoes a newer local save.
    setVersion: useCallback((id: string, value: number) => {
      versions.current.set(id, Math.max(value, versions.current.get(id) ?? 0));
    }, []),
    takePendingFile: (id: string) => {
      const file = pendingFiles.current.get(id);
      pendingFiles.current.delete(id);
      return file;
    },
  };
}
