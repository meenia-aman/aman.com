"use client";

import { Check, CloudOff, LoaderCircle, RotateCcw, Save, Undo2 } from "lucide-react";
import type { ReactNode } from "react";
import type { SaveStatus } from "@/hooks/use-canvas-editor";
import { Button } from "../ui/button";

// Plain sync wording: where the note is stored doesn't matter while writing.
const labels: Record<SaveStatus, string> = {
  loading: "Loading…", saved: "Synced", unsaved: "Not synced", saving: "Syncing…",
  error: "Sync failed", conflict: "Changed in another tab", blocked: "Not loaded",
};

/**
 * Save status, any error, and a Save button, shared by the canvas and note editors. After a
 * failed save the button becomes Retry, and `onDiscard` offers to drop the unsaved changes.
 * `onRetryLoad` offers to load content that failed to load.
 */
export function SaveIndicator({
  status, message, onSave, readOnly = false, onDiscard, onRetryLoad, children,
}: {
  status: SaveStatus; message: string; onSave: () => void; readOnly?: boolean;
  onDiscard?: () => void; onRetryLoad?: () => void; children?: ReactNode;
}) {
  const busy = status === "saving" || status === "loading";
  const Icon = busy ? LoaderCircle : status === "saved" ? Check : CloudOff;
  const showSave = !readOnly || status === "error" || status === "unsaved";
  if (readOnly && !children && !message && status === "saved") return null;
  return (
    <div className="workspace-canvas-status">
      <p role="status" data-status={status}>
        <Icon size={14} aria-hidden className={busy ? "command-spinner" : undefined} />
        {labels[status]}
      </p>
      {message && <p className="field-error" role="alert">{message}{status === "conflict" && " Reload the page to get the latest version."}</p>}
      {children}
      {onRetryLoad && <Button type="button" variant="outline" size="sm" onClick={onRetryLoad}><RotateCcw aria-hidden />Retry loading</Button>}
      {onDiscard && <Button type="button" variant="ghost" size="sm" onClick={onDiscard}><Undo2 aria-hidden />Discard changes</Button>}
      {showSave && status !== "blocked" && (
        <Button type="button" variant="outline" size="sm" disabled={busy || status === "conflict"} aria-keyshortcuts="Meta+S Control+S" onClick={onSave}>
          {status === "error" ? <><RotateCcw aria-hidden />Retry sync</> : <><Save aria-hidden />Sync now</>}
        </Button>
      )}
    </div>
  );
}
