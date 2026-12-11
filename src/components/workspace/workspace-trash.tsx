"use client";

import { Folder, RotateCcw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useWorkspace, type WorkspaceFailure } from "@/hooks/use-workspace";
import { workspaceApi } from "@/lib/workspace-client";
import { workspaceRequestMessage } from "@/lib/workspace-request-error";
import type { TreeJson } from "@/lib/workspace";
import { Button } from "../ui/button";
import { ItemIcon, kindLabels } from "./item-icon";
import { ListSkeleton, LoadError, PendingRow } from "./skeleton";

type Row = { type: "folder" | "item"; id: string; name: string; detail: string; kind?: "note" | "canvas" | "file" };

export function WorkspaceTrash() {
  const { actions, setVersion } = useWorkspace();
  const [trash, setTrash] = useState<TreeJson | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [mutationError, setMutationError] = useState<{ message: string; retry: () => void } | null>(null);
  const [pending, setPending] = useState<{ id: string; action: "restore" | "purge" } | null>(null);
  const mutating = useRef(false);
  const sequence = useRef(0);
  const [confirming, setConfirming] = useState<string | null>(null);

  const load = useCallback(async () => {
    const request = ++sequence.current;
    setLoading(true);
    setError("");
    try {
      const next = await workspaceApi<TreeJson>("/api/admin/workspace/trash");
      if (request !== sequence.current) return;
      next.items.forEach((item) => setVersion(item.id, item.version));
      setTrash(next);
    } catch (failure) {
      if (request === sequence.current) setError(workspaceRequestMessage(failure, "The trash could not be loaded."));
    } finally {
      if (request === sequence.current) setLoading(false);
    }
  }, [setVersion]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the trash once on open.
    void load();
    return () => { sequence.current += 1; };
  }, [load]);

  async function act(row: Row, action: "restore" | "purge") {
    if (mutating.current) return;
    mutating.current = true;
    setPending({ id: row.id, action });
    setMutationError(null);
    setConfirming(null);
    const options = { onError: (failure: WorkspaceFailure) => setMutationError({ message: failure.message, retry: () => void act(row, action) }) };
    try {
      const saved = row.type === "folder"
        ? await (action === "restore" ? actions.updateFolder(row.id, { archived: false }, options) : actions.purgeFolder(row.id, options))
        : await (action === "restore" ? actions.updateItem(row.id, { archived: false }, options) : actions.purgeItem(row.id, options));
      if (saved) await load();
    } finally {
      mutating.current = false;
      setPending(null);
    }
  }

  const rows: Row[] = trash ? [
    ...trash.folders.map((folder) => ({ type: "folder" as const, id: folder.id, name: folder.name, detail: "Folder and everything in it" })),
    ...trash.items.map((item) => ({ type: "item" as const, id: item.id, name: item.title, detail: kindLabels[item.kind], kind: item.kind })),
  ] : [];

  return (
    <div className="workspace-page">
      <header className="admin-heading">
        <div><h1>Trash</h1><p className="muted">Restore items, or delete them and their stored files permanently.</p></div>
      </header>
      {mutationError && <LoadError message={mutationError.message} onRetry={mutationError.retry} />}
      {loading ? <ListSkeleton label="Loading trash…" /> : error ? <LoadError message={error} onRetry={() => void load()} /> : !rows.length ? <p className="empty-state">The trash is empty.</p> : (
        <ul className="workspace-list workspace-trash" aria-label="Items in the trash">
          {rows.map((row) => (
            <li key={row.id}>
              <div>
                {row.kind ? <ItemIcon kind={row.kind} /> : <Folder size={15} aria-hidden />}
                <span className="workspace-list-title">{row.name}</span>
                <span className="workspace-list-meta">{row.detail}</span>
                {pending?.id === row.id ? <PendingRow label={pending.action === "restore" ? "Restoring…" : "Deleting…"} /> : <span className="workspace-trash-actions">
                  <Button type="button" size="sm" variant="outline" disabled={Boolean(pending)} onClick={() => void act(row, "restore")}><RotateCcw aria-hidden />Restore</Button>
                  {confirming === row.id
                    ? <Button type="button" size="sm" variant="destructive" disabled={Boolean(pending)} onClick={() => void act(row, "purge")}>Confirm delete</Button>
                    : <Button type="button" size="sm" variant="ghost" disabled={Boolean(pending)} aria-label={`Delete ${row.name} permanently`} onClick={() => setConfirming(row.id)}><Trash2 aria-hidden />Delete</Button>}
                </span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
