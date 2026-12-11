"use client";

import { Folder, LoaderCircle } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { defaultTitles, folderPath, useWorkspace, type WorkspaceFailure } from "@/hooks/use-workspace";
import type { WorkspaceItemKind } from "@/lib/workspace";
import { Button } from "../ui/button";
import { ItemIcon } from "./item-icon";

export type NewWorkspaceKind = Exclude<WorkspaceItemKind, "file"> | "folder";
export type NameTarget = { trigger: HTMLButtonElement } & (
  | { type: "create"; kind: NewWorkspaceKind; parentId: string | null }
  | { type: "rename"; kind: WorkspaceItemKind | "folder"; id: string; name: string }
);

export function NameDialog({ target, onClose }: { target: NameTarget; onClose: () => void }) {
  const { actions, creation, folders, refresh } = useWorkspace();
  const modal = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const submit = useRef<HTMLButtonElement>(null);
  const backdropPressed = useRef(false);
  const submitting = useRef(false);
  const id = useId();
  const creating = target.type === "create";
  const initial = creating ? "" : target.name;
  const [name, setName] = useState(initial);
  const [pendingLabel, setPendingLabel] = useState("");
  const [error, setError] = useState<WorkspaceFailure | null>(null);
  const saving = Boolean(pendingLabel);
  const defaultName = defaultTitles[target.kind];
  const next = name.trim() || (creating ? defaultName : "");
  const blocked = creating ? Boolean(creation) : !next || next === initial;
  const location = creating ? ["Workspace", ...folderPath(folders, target.parentId).map((folder) => folder.name)].join(" / ") : "";
  const actionLabel = error?.refreshOnly ? "Check workspace" : error ? "Retry" : creating ? "Create" : "Save";

  useLayoutEffect(() => {
    const dialog = modal.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    input.current?.focus({ preventScroll: true });
    input.current?.select();
  }, []);

  useEffect(() => {
    if (error && !saving) submit.current?.focus({ preventScroll: true });
  }, [error, saving]);

  function close() {
    modal.current?.close();
    target.trigger.focus({ preventScroll: true });
    onClose();
  }

  async function save() {
    if (submitting.current || blocked) return;
    submitting.current = true;
    setPendingLabel(error?.refreshOnly ? "Refreshing…" : creating ? "Creating…" : "Saving…");
    try {
      if (error?.refreshOnly) {
        await refresh();
        close();
        return;
      }

      setError(null);
      const options = { onError: setError };
      const saved = target.type === "create"
        ? target.kind === "folder"
          ? await actions.createFolder(next, target.parentId, options)
          : await actions.createItem(target.kind, target.parentId, next, undefined, options)
        : target.kind === "folder"
          ? await actions.updateFolder(target.id, { name: next }, options)
          : await actions.updateItem(target.id, { title: next }, options);
      if (saved) close();
    } finally {
      submitting.current = false;
      setPendingLabel("");
    }
  }

  return createPortal(
    <dialog ref={modal} className="workspace-name-dialog" aria-labelledby={`${id}-title`}
      aria-describedby={[location && `${id}-location`, error && `${id}-error`].filter(Boolean).join(" ") || undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (!submitting.current) close();
      }}
      onPointerDown={(event) => {
        backdropPressed.current = event.target === event.currentTarget && !submitting.current;
      }}
      onClick={(event) => {
        if (backdropPressed.current && event.target === event.currentTarget && !submitting.current) close();
      }}>
      <div className="workspace-name-panel">
        <header className="workspace-name-header">
          <span className="workspace-name-icon">
            {target.kind === "folder" ? <Folder size={20} aria-hidden /> : <ItemIcon kind={target.kind} size={20} />}
          </span>
          <div>
            <h2 id={`${id}-title`}>{creating ? `New ${target.kind}` : "Rename"}</h2>
            {location && <p id={`${id}-location`}>In: {location}</p>}
          </div>
        </header>
        <form className="workspace-name-form" aria-busy={saving} onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <label className="workspace-name-label">
            Name
            <input ref={input} className="workspace-name-input" placeholder={creating ? defaultName : undefined}
              required={!creating} maxLength={target.kind === "folder" ? 80 : 160} value={name} disabled={saving}
              onChange={(event) => {
                setName(event.target.value);
                if (!error?.refreshOnly) setError(null);
              }} />
          </label>
          {error && <p id={`${id}-error`} className="workspace-name-error" role="alert">{error.message}</p>}
          <div className="workspace-name-actions">
            <Button type="button" variant="outline" disabled={saving} onClick={close}>Cancel</Button>
            <Button ref={submit} type="submit" disabled={saving || blocked}>
              {saving ? <><LoaderCircle className="command-spinner" aria-hidden />{pendingLabel}</> : actionLabel}
            </Button>
          </div>
        </form>
        <span className="sr-only" role="status">{pendingLabel}</span>
      </div>
    </dialog>,
    document.body,
  );
}
