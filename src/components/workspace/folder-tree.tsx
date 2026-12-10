"use client";

import { ChevronRight, FilePlus, Folder, FolderInput, FolderOpen, FolderPlus, PenTool, Pencil, Pin, PinOff, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { useWorkspace } from "@/hooks/use-workspace";
import { itemPath } from "@/lib/workspace-client";
import type { FolderJson, ItemSummaryJson, WorkspaceItemKind } from "@/lib/workspace";
import { MoveDialog, type MoveTarget } from "./move-dialog";
import { RowMenu, type MenuAction } from "./row-menu";
import { ItemIcon } from "./item-icon";

type Editing = { type: "rename-folder" | "rename-item"; id: string } | { type: "new-folder"; parentId: string | null };

const byOrder = <T extends { sortOrder: number }>(name: (value: T) => string) => (a: T, b: T) =>
  a.sortOrder - b.sortOrder || name(a).localeCompare(name(b), undefined, { sensitivity: "base" });

/** Inline text field for naming a folder or item. Enter or blur saves, Escape cancels. */
function NameField({ label, initial, onSave, onCancel }: { label: string; initial: string; onSave: (name: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState(initial);
  const finish = () => {
    const name = value.trim();
    if (name && name !== initial) onSave(name);
    else onCancel();
  };
  return (
    <input className="tree-name-field" aria-label={label} autoFocus value={value} maxLength={160}
      onFocus={(event) => event.currentTarget.select()} onChange={(event) => setValue(event.target.value)} onBlur={finish}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          event.stopPropagation();
          onCancel();
        }
      }} />
  );
}

export function FolderTree({ onUpload }: { onUpload: (folderId: string | null) => void }) {
  const { tree, expanded, toggle, actions } = useWorkspace();
  const pathname = usePathname();
  const router = useRouter();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [moving, setMoving] = useState<MoveTarget | null>(null);

  const { childFolders, childItems } = useMemo(() => {
    const childFolders = new Map<string | null, FolderJson[]>();
    const childItems = new Map<string | null, ItemSummaryJson[]>();
    for (const folder of tree.folders) childFolders.set(folder.parentId, [...(childFolders.get(folder.parentId) ?? []), folder]);
    for (const item of tree.items) childItems.set(item.folderId, [...(childItems.get(item.folderId) ?? []), item]);
    childFolders.forEach((list) => list.sort(byOrder((folder) => folder.name)));
    childItems.forEach((list) => list.sort(byOrder((item) => item.title)));
    return { childFolders, childItems };
  }, [tree]);

  const create = (kind: WorkspaceItemKind, folderId: string | null) => void actions.createItem(kind, folderId);
  const creationActions = (folderId: string | null): MenuAction[] => [
    { label: "New note", icon: <FilePlus size={14} aria-hidden />, onSelect: () => create("note", folderId) },
    { label: "New canvas", icon: <PenTool size={14} aria-hidden />, onSelect: () => create("canvas", folderId) },
    { label: "Upload file", icon: <Upload size={14} aria-hidden />, onSelect: () => onUpload(folderId) },
    {
      label: "New folder", icon: <FolderPlus size={14} aria-hidden />,
      onSelect: () => {
        if (folderId) toggle(folderId, true);
        setEditing({ type: "new-folder", parentId: folderId });
      },
    },
  ];

  function newFolderRow(parentId: string | null, depth: number): ReactNode {
    if (editing?.type !== "new-folder" || editing.parentId !== parentId) return null;
    return (
      <li className="tree-row" style={{ "--depth": depth } as React.CSSProperties}>
        <span className="tree-twisty" aria-hidden />
        <Folder size={15} aria-hidden className="tree-icon" />
        <NameField label="New folder name" initial="" onCancel={() => setEditing(null)}
          onSave={(name) => {
            setEditing(null);
            void actions.createFolder(name, parentId);
          }} />
      </li>
    );
  }

  function renderLevel(parentId: string | null, depth: number): ReactNode {
    const folders = childFolders.get(parentId) ?? [];
    const items = childItems.get(parentId) ?? [];
    return (
      <>
        {newFolderRow(parentId, depth)}
        {folders.map((folder) => {
          const open = expanded.has(folder.id);
          const renaming = editing?.type === "rename-folder" && editing.id === folder.id;
          const FolderIcon = open ? FolderOpen : Folder;
          return (
            <li key={folder.id}>
              <div className="tree-row" style={{ "--depth": depth } as React.CSSProperties}>
                <button type="button" className="tree-twisty" aria-label={`${open ? "Collapse" : "Expand"} ${folder.name}`} aria-expanded={open} onClick={() => toggle(folder.id)}>
                  <ChevronRight size={14} aria-hidden data-open={open || undefined} />
                </button>
                <FolderIcon size={15} aria-hidden className="tree-icon" />
                {renaming
                  ? <NameField label="Folder name" initial={folder.name} onCancel={() => setEditing(null)}
                    onSave={(name) => {
                      setEditing(null);
                      void actions.updateFolder(folder.id, { name });
                    }} />
                  : <button type="button" className="tree-label" aria-expanded={open} onClick={() => toggle(folder.id)} onDoubleClick={() => setEditing({ type: "rename-folder", id: folder.id })}>{folder.name}</button>}
                <RowMenu label={`Actions for folder ${folder.name}`} actions={[
                  ...creationActions(folder.id),
                  { label: "Rename", icon: <Pencil size={14} aria-hidden />, onSelect: () => setEditing({ type: "rename-folder", id: folder.id }) },
                  { label: "Move…", icon: <FolderInput size={14} aria-hidden />, onSelect: () => setMoving({ type: "folder", id: folder.id, name: folder.name, parentId: folder.parentId }) },
                  { label: "Move to trash", icon: <Trash2 size={14} aria-hidden />, destructive: true, onSelect: () => void actions.updateFolder(folder.id, { archived: true }) },
                ]} />
              </div>
              {open && <ul>{renderLevel(folder.id, depth + 1)}</ul>}
            </li>
          );
        })}
        {items.map((item) => {
          const current = pathname === itemPath(item.id);
          const renaming = editing?.type === "rename-item" && editing.id === item.id;
          return (
            <li key={item.id}>
              <div className="tree-row" data-current={current || undefined} style={{ "--depth": depth } as React.CSSProperties}>
                <span className="tree-twisty" aria-hidden />
                <ItemIcon kind={item.kind} className="tree-icon" />
                {renaming
                  ? <NameField label="Title" initial={item.title} onCancel={() => setEditing(null)}
                    onSave={(title) => {
                      setEditing(null);
                      void actions.updateItem(item.id, { title });
                    }} />
                  : <Link className="tree-label" href={itemPath(item.id)} aria-current={current ? "page" : undefined}>
                    {item.title}{item.pinned && <Pin size={11} aria-label="Pinned" className="tree-pin" />}
                  </Link>}
                <RowMenu label={`Actions for ${item.title}`} actions={[
                  { label: "Rename", icon: <Pencil size={14} aria-hidden />, onSelect: () => setEditing({ type: "rename-item", id: item.id }) },
                  item.pinned
                    ? { label: "Unpin", icon: <PinOff size={14} aria-hidden />, onSelect: () => void actions.updateItem(item.id, { pinned: false }) }
                    : { label: "Pin", icon: <Pin size={14} aria-hidden />, onSelect: () => void actions.updateItem(item.id, { pinned: true }) },
                  { label: "Move…", icon: <FolderInput size={14} aria-hidden />, onSelect: () => setMoving({ type: "item", id: item.id, name: item.title, parentId: item.folderId }) },
                  {
                    label: "Move to trash", icon: <Trash2 size={14} aria-hidden />, destructive: true,
                    onSelect: async () => {
                      if (await actions.updateItem(item.id, { archived: true }) && current) router.push("/admin/notes");
                    },
                  },
                ]} />
              </div>
            </li>
          );
        })}
      </>
    );
  }

  const empty = !tree.folders.length && !tree.items.length && editing?.type !== "new-folder";
  return (
    <>
      <div className="tree-heading">
        <span>Workspace</span>
        <RowMenu label="Add to workspace" actions={creationActions(null)} />
      </div>
      {empty
        ? <p className="tree-empty">Nothing here yet. Use the ⋯ menu to add a note, canvas, file, or folder.</p>
        : <ul className="tree">{renderLevel(null, 0)}</ul>}
      {moving && <MoveDialog target={moving} onClose={() => setMoving(null)} />}
    </>
  );
}
