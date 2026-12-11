"use client";

import { FilePlus, PenTool, Pin } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { folderPath, useWorkspace } from "@/hooks/use-workspace";
import { itemPath } from "@/lib/workspace-client";
import type { ItemSummaryJson } from "@/lib/workspace";
import { Button } from "../ui/button";
import { ItemIcon, kindLabels } from "./item-icon";
import { NameDialog, type NameTarget } from "./name-dialog";
import { ListSkeleton, LoadError } from "./skeleton";

const updated = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function ItemList({ items, label }: { items: ItemSummaryJson[]; label: string }) {
  const { folders } = useWorkspace();
  return (
    <ul className="workspace-list" aria-label={label}>
      {items.map((item) => (
        <li key={item.id}>
          <Link href={itemPath(item.id)}>
            <ItemIcon kind={item.kind} />
            <span className="workspace-list-title">{item.title}</span>
            <span className="workspace-list-meta">
              {folderPath(folders, item.folderId).map((folder) => folder.name).join(" / ") || "Workspace"} · {kindLabels[item.kind]} · {/* Server and browser time zones differ; the browser's wins. */}
              <time dateTime={item.updatedAt} suppressHydrationWarning>{updated.format(new Date(item.updatedAt))}</time>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function WorkspaceHome() {
  const { tree, creation, refresh, refreshing, refreshError } = useWorkspace();
  const [naming, setNaming] = useState<NameTarget | null>(null);
  const pinned = tree.items.filter((item) => item.pinned);
  const recent = [...tree.items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 12);

  return (
    <div className="workspace-page">
      <header className="admin-heading">
        <div><h1>Notes</h1><p className="muted">Private notes, canvases, and files. Nothing here is public.</p></div>
        <div className="admin-actions">
          <Button type="button" variant="outline" disabled={Boolean(creation)} onClick={(event) => setNaming({ type: "create", kind: "canvas", parentId: null, trigger: event.currentTarget })}><PenTool aria-hidden />New canvas</Button>
          <Button type="button" disabled={Boolean(creation)} onClick={(event) => setNaming({ type: "create", kind: "note", parentId: null, trigger: event.currentTarget })}><FilePlus aria-hidden />New note</Button>
        </div>
      </header>
      {pinned.length > 0 && <section className="workspace-section">
        <h2><Pin size={15} aria-hidden />Pinned</h2>
        <ItemList items={pinned} label="Pinned items" />
      </section>}
      <section className="workspace-section">
        <h2>Recently edited</h2>
        {recent.length ? <ItemList items={recent} label="Recently edited items" />
          : refreshing ? <ListSkeleton label="Loading workspace items…" />
            : refreshError ? <LoadError message={refreshError} onRetry={() => void refresh()} />
              : <p className="empty-state">Create a note or canvas to get started.</p>}
      </section>
      {/* The same naming dialog as the sidebar, so every create starts with a name. */}
      {naming && <NameDialog target={naming} onClose={() => setNaming(null)} />}
    </div>
  );
}
