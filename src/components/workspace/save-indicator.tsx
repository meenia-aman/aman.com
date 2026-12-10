"use client";

import { Check, CloudOff, LoaderCircle, Save } from "lucide-react";
import type { ReactNode } from "react";
import type { SaveStatus } from "@/hooks/use-canvas-editor";
import { Button } from "../ui/button";

const labels: Record<SaveStatus, string> = {
  loading: "Loading…", saved: "Saved to R2", unsaved: "Unsaved changes", saving: "Saving…",
  error: "Not saved", conflict: "Changed in another tab",
};

/** Save status, any error, and a Save button, shared by the canvas and note editors. */
export function SaveIndicator({ status, message, onSave, children }: { status: SaveStatus; message: string; onSave: () => void; children?: ReactNode }) {
  const busy = status === "saving" || status === "loading";
  const Icon = busy ? LoaderCircle : status === "saved" ? Check : CloudOff;
  return (
    <div className="workspace-canvas-status">
      <p role="status" data-status={status}>
        <Icon size={14} aria-hidden className={busy ? "command-spinner" : undefined} />
        {labels[status]}
      </p>
      {message && <p className="field-error" role="alert">{message}{status === "conflict" && " Reload the page to get the latest version."}</p>}
      {children}
      <Button type="button" variant="outline" size="sm" disabled={busy || status === "conflict"} aria-keyshortcuts="Meta+S Control+S" onClick={onSave}>
        <Save aria-hidden />Save
      </Button>
    </div>
  );
}
