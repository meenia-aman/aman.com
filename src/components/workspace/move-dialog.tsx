"use client";

import { Folder, Home, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useWorkspace } from "@/hooks/use-workspace";
import type { FolderJson } from "@/lib/workspace";
import { Button } from "../ui/button";

export type MoveTarget = { type: "folder" | "item"; id: string; name: string; parentId: string | null };

function sortFolders(folders: FolderJson[]) {
  return [...folders].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

/** Picks a destination folder. A folder can't move into itself or its subfolders. */
export function MoveDialog({ target, onClose }: { target: MoveTarget; onClose: () => void }) {
  const { tree, actions } = useWorkspace();
  const modal = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [destination, setDestination] = useState<string | null>(target.parentId);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!modal.current?.open) modal.current?.showModal();
  }, []);

  const options = useMemo(() => {
    const children = new Map<string | null, FolderJson[]>();
    for (const folder of tree.folders) children.set(folder.parentId, [...(children.get(folder.parentId) ?? []), folder]);
    const rows: { folder: FolderJson; depth: number }[] = [];
    const visit = (parentId: string | null, depth: number) => {
      for (const folder of sortFolders(children.get(parentId) ?? [])) {
        if (target.type === "folder" && folder.id === target.id) continue;
        rows.push({ folder, depth });
        visit(folder.id, depth + 1);
      }
    };
    visit(null, 0);
    return rows;
  }, [tree.folders, target]);

  async function move() {
    setSaving(true);
    const result = target.type === "folder"
      ? await actions.updateFolder(target.id, { parentId: destination })
      : await actions.updateItem(target.id, { folderId: destination });
    setSaving(false);
    if (result) modal.current?.close();
  }

  return createPortal(
    <dialog ref={modal} className="media-dialog move-dialog" aria-labelledby={heading} onClose={onClose}>
      <header className="media-dialog-header">
        <h2 id={heading}>Move “{target.name}”</h2>
        <Button type="button" variant="ghost" size="icon" aria-label="Close" onClick={() => modal.current?.close()}><X aria-hidden /></Button>
      </header>
      <div className="media-dialog-form">
        <div className="move-options" role="radiogroup" aria-label="Destination folder">
          <label className="move-option">
            <input type="radio" name="destination" checked={destination === null} onChange={() => setDestination(null)} />
            <Home size={15} aria-hidden />Workspace
          </label>
          {options.map(({ folder, depth }) => (
            <label key={folder.id} className="move-option" style={{ paddingLeft: `${12 + (depth + 1) * 16}px` }}>
              <input type="radio" name="destination" checked={destination === folder.id} onChange={() => setDestination(folder.id)} />
              <Folder size={15} aria-hidden />{folder.name}
            </label>
          ))}
        </div>
        <div className="media-dialog-actions">
          <Button type="button" variant="outline" onClick={() => modal.current?.close()}>Cancel</Button>
          <Button type="button" disabled={saving || destination === target.parentId} onClick={() => void move()}>{saving ? "Moving…" : "Move here"}</Button>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
