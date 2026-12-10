"use client";

import { Folder, RotateCcw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useWorkspace } from "@/hooks/use-workspace";
import { workspaceApi } from "@/lib/workspace-client";
import type { TreeJson } from "@/lib/workspace";
import { Button } from "../ui/button";
import { ItemIcon, kindLabels } from "./item-icon";

type Row = { type: "folder" | "item"; id: string; name: string; detail: string; kind?: "note" | "canvas" | "file" };

export function WorkspaceTrash() {
  const { actions, setVersion } = useWorkspace();
  const [trash, setTrash] = useState<TreeJson | null>(null);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const next = await workspaceApi<TreeJson>("/api/admin/workspace/trash");
      next.items.forEach((item) => setVersion(item.id, item.version));
      setTrash(next);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The trash could not be loaded.");
    }
  }, [setVersion]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the trash once on open.
    void load();
  }, [load]);

  async function act(row: Row, action: "restore" | "purge") {
    setConfirming(null);
    if (row.type === "folder") {
      await (action === "restore" ? actions.updateFolder(row.id, { archived: false }) : actions.purgeFolder(row.id));
    } else {
      await (action === "restore" ? actions.updateItem(row.id, { archived: false }) : actions.purgeItem(row.id));
    }
    await load();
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
      {error && <p className="form-error" role="alert">{error}</p>}
      {!trash ? <p className="muted" role="status">Loading…</p> : !rows.length ? <p className="empty-state">The trash is empty.</p> : (
        <ul className="workspace-list workspace-trash" aria-label="Items in the trash">
          {rows.map((row) => (
            <li key={row.id}>
              <div>
                {row.kind ? <ItemIcon kind={row.kind} /> : <Folder size={15} aria-hidden />}
                <span className="workspace-list-title">{row.name}</span>
                <span className="workspace-list-meta">{row.detail}</span>
                <span className="workspace-trash-actions">
                  <Button type="button" size="sm" variant="outline" onClick={() => void act(row, "restore")}><RotateCcw aria-hidden />Restore</Button>
                  {confirming === row.id
                    ? <Button type="button" size="sm" variant="destructive" onClick={() => void act(row, "purge")}>Confirm delete</Button>
                    : <Button type="button" size="sm" variant="ghost" aria-label={`Delete ${row.name} permanently`} onClick={() => setConfirming(row.id)}><Trash2 aria-hidden />Delete</Button>}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
