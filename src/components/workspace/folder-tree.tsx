"use client";

import { ChevronRight, FilePlus, Folder, FolderInput, FolderOpen, FolderPlus, MoreHorizontal, PenTool, Pencil, Pin, PinOff, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { useWorkspace, type WorkspaceFailure } from "@/hooks/use-workspace";
import { itemPath } from "@/lib/workspace-client";
import type { FolderJson, ItemSummaryJson } from "@/lib/workspace";
import { Button } from "../ui/button";
import { ItemIcon } from "./item-icon";
import { MoveDialog, type MoveTarget } from "./move-dialog";
import { NameDialog, type NameTarget, type NewWorkspaceKind } from "./name-dialog";
import { RowMenu, type MenuAction } from "./row-menu";
import { PendingRow } from "./skeleton";

const byOrder = <T extends { sortOrder: number }>(name: (value: T) => string) => (a: T, b: T) =>
  a.sortOrder - b.sortOrder || name(a).localeCompare(name(b), undefined, { sensitivity: "base" });

export function FolderTree({ onUpload, onNavigate }: {
  onUpload: (folderId: string | null) => void; onNavigate: () => void;
}) {
  const { tree, expanded, toggle, actions, creation, setError } = useWorkspace();
  const pathname = usePathname();
  const router = useRouter();
  const [naming, setNaming] = useState<NameTarget | null>(null);
  const [moving, setMoving] = useState<MoveTarget | null>(null);
  const [mutations, setMutations] = useState(() => new Map<string, string>());
  const changing = useRef(new Set<string>());

  const { childFolders, childItems } = useMemo(() => {
    const childFolders = new Map<string | null, FolderJson[]>();
    const childItems = new Map<string | null, ItemSummaryJson[]>();
    for (const folder of tree.folders) childFolders.set(folder.parentId, [...(childFolders.get(folder.parentId) ?? []), folder]);
    for (const item of tree.items) childItems.set(item.folderId, [...(childItems.get(item.folderId) ?? []), item]);
    childFolders.forEach((list) => list.sort(byOrder((folder) => folder.name)));
    childItems.forEach((list) => list.sort(byOrder((item) => item.title)));
    return { childFolders, childItems };
  }, [tree]);

  const create = (kind: NewWorkspaceKind, parentId: string | null) =>
    (trigger: HTMLButtonElement) => setNaming({ type: "create", kind, parentId, trigger });
  const rename = (kind: NameTarget["kind"], id: string, name: string) =>
    (trigger: HTMLButtonElement) => setNaming({ type: "rename", kind, id, name, trigger });
  const creationActions = (folderId: string | null): MenuAction[] => creation ? [] : [
    { label: "New note", icon: <FilePlus size={14} aria-hidden />, onSelect: create("note", folderId) },
    { label: "New canvas", icon: <PenTool size={14} aria-hidden />, onSelect: create("canvas", folderId) },
    { label: "Upload file", icon: <Upload size={14} aria-hidden />, onSelect: () => onUpload(folderId) },
    { label: "New folder", icon: <FolderPlus size={14} aria-hidden />, onSelect: create("folder", folderId) },
  ];

  async function changeRow(id: string, label: string, action: (onError: (error: WorkspaceFailure) => void) => Promise<unknown>) {
    if (changing.current.has(id)) return;
    changing.current.add(id);
    setMutations((current) => new Map(current).set(id, label));
    setError(null);
    try {
      await action((error) => setError({ ...error, retry: () => void changeRow(id, label, action) }));
    } finally {
      changing.current.delete(id);
      setMutations((current) => {
        const next = new Map(current);
        next.delete(id);
        return next;
      });
    }
  }

  function renderLevel(parentId: string | null, depth: number): ReactNode {
    const folders = childFolders.get(parentId) ?? [];
    const items = childItems.get(parentId) ?? [];
    return (
      <>
        {creation?.kind === "file" && creation.folderId === parentId && (
          <li className="tree-row" style={{ "--depth": depth } as React.CSSProperties}>
            <span className="tree-twisty" aria-hidden />
            <PendingRow label="Preparing upload…" />
          </li>
        )}
        {folders.map((folder) => {
          const open = expanded.has(folder.id);
          const FolderIcon = open ? FolderOpen : Folder;
          const pending = mutations.get(folder.id);
          return (
            <li key={folder.id}>
              <div className="tree-row" style={{ "--depth": depth } as React.CSSProperties}>
                <button type="button" className="tree-twisty" aria-label={`${open ? "Collapse" : "Expand"} ${folder.name}`} aria-expanded={open} onClick={() => toggle(folder.id)}>
                  <ChevronRight size={14} aria-hidden data-open={open || undefined} />
                </button>
                <FolderIcon size={15} aria-hidden className="tree-icon" />
                {pending ? <PendingRow label={pending} /> : <>
                  <button type="button" className="tree-label" aria-expanded={open} onClick={() => toggle(folder.id)}
                    onDoubleClick={(event) => rename("folder", folder.id, folder.name)(event.currentTarget)}>{folder.name}</button>
                  <RowMenu label={`Actions for folder ${folder.name}`} actions={[
                    ...creationActions(folder.id),
                    { label: "Rename", icon: <Pencil size={14} aria-hidden />, onSelect: rename("folder", folder.id, folder.name) },
                    { label: "Move…", icon: <FolderInput size={14} aria-hidden />, onSelect: () => setMoving({ type: "folder", id: folder.id, name: folder.name, parentId: folder.parentId }) },
                    {
                      label: "Move to trash", icon: <Trash2 size={14} aria-hidden />, destructive: true,
                      onSelect: () => void changeRow(folder.id, "Moving to trash…", (onError) => actions.updateFolder(folder.id, { archived: true }, { onError })),
                    },
                  ]} />
                </>}
              </div>
              {open && <ul>{renderLevel(folder.id, depth + 1)}</ul>}
            </li>
          );
        })}
        {items.map((item) => {
          const current = pathname === itemPath(item.id);
          const pending = mutations.get(item.id);
          return (
            <li key={item.id}>
              <div className="tree-row" data-current={current || undefined} style={{ "--depth": depth } as React.CSSProperties}>
                <span className="tree-twisty" aria-hidden />
                <ItemIcon kind={item.kind} className="tree-icon" />
                {pending ? <PendingRow label={pending} /> : <>
                  <Link className="tree-label" href={itemPath(item.id)} aria-current={current ? "page" : undefined} onNavigate={onNavigate}>
                    {item.title}{item.pinned && <Pin size={11} aria-label="Pinned" className="tree-pin" />}
                  </Link>
                  <RowMenu label={`Actions for ${item.title}`} actions={[
                    { label: "Rename", icon: <Pencil size={14} aria-hidden />, onSelect: rename(item.kind, item.id, item.title) },
                    {
                      label: item.pinned ? "Unpin" : "Pin", icon: item.pinned ? <PinOff size={14} aria-hidden /> : <Pin size={14} aria-hidden />,
                      onSelect: () => void changeRow(item.id, item.pinned ? "Unpinning…" : "Pinning…",
                        (onError) => actions.updateItem(item.id, { pinned: !item.pinned }, { onError })),
                    },
                    { label: "Move…", icon: <FolderInput size={14} aria-hidden />, onSelect: () => setMoving({ type: "item", id: item.id, name: item.title, parentId: item.folderId }) },
                    {
                      label: "Move to trash", icon: <Trash2 size={14} aria-hidden />, destructive: true,
                      onSelect: () => void changeRow(item.id, "Moving to trash…", async (onError) => {
                        const archived = await actions.updateItem(item.id, { archived: true }, { onError });
                        if (archived && window.location.pathname === itemPath(item.id)) router.push("/admin/notes");
                      }),
                    },
                  ]} />
                </>}
              </div>
            </li>
          );
        })}
      </>
    );
  }

  const empty = !tree.folders.length && !tree.items.length && creation?.kind !== "file";
  return (
    <>
      <div className="tree-heading">
        <span>Workspace</span>
        {creation && !naming ? <Button type="button" variant="ghost" size="icon" className="size-6" aria-label="Add to workspace" disabled><MoreHorizontal aria-hidden /></Button>
          : <RowMenu label="Add to workspace" actions={creationActions(null)} />}
      </div>
      {empty
        ? <p className="tree-empty">Nothing here yet. Use the ⋯ menu to add a note, canvas, file, or folder.</p>
        : <ul className="tree">{renderLevel(null, 0)}</ul>}
      {moving && <MoveDialog target={moving} onClose={() => setMoving(null)} />}
      {naming && <NameDialog target={naming} onClose={() => setNaming(null)} />}
    </>
  );
}
