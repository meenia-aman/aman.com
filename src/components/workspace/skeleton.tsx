import { LoaderCircle } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";

export function Skeleton({ className }: { className?: string }) {
  return <span className={cn("workspace-skeleton", className)} aria-hidden="true" />;
}

export function LoadingSkeleton({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <span className="sr-only" role="status">{label}</span>
      <div aria-busy="true">{children}</div>
    </div>
  );
}

export function SkeletonLines() {
  return (
    <div className="workspace-skeleton-lines">
      <Skeleton /><Skeleton /><Skeleton />
    </div>
  );
}

export function NoteSkeleton() {
  return (
    <LoadingSkeleton label="Loading note…">
      <div className="workspace-skeleton-note">
        <Skeleton className="workspace-skeleton-toolbar" />
        <div className="note-prose">
          <SkeletonLines />
          <SkeletonLines />
        </div>
      </div>
    </LoadingSkeleton>
  );
}

export function CanvasSkeleton({ label = "Loading Excalidraw…", compact = false }: { label?: string; compact?: boolean }) {
  return (
    <LoadingSkeleton label={label} className={cn("workspace-skeleton-canvas", !compact && "workspace-canvas-loading")}>
      {!compact && <Skeleton className="workspace-skeleton-toolbar" />}
    </LoadingSkeleton>
  );
}

export function ListSkeleton({ label }: { label: string }) {
  return (
    <LoadingSkeleton label={label} className="workspace-skeleton-list">
      {[1, 2, 3, 4].map((row) => (
        <div className="workspace-skeleton-list-row" key={row}>
          <Skeleton /><Skeleton />
        </div>
      ))}
    </LoadingSkeleton>
  );
}

export function PendingRow({ label }: { label: string }) {
  return (
    <div className="workspace-status workspace-pending-row" role="status">
      <LoaderCircle size={14} className="command-spinner" aria-hidden="true" />
      <span>{label}</span>
      <Skeleton />
    </div>
  );
}

export function LoadError({ message, onRetry, retryLabel = "Retry" }: { message: string; onRetry: () => void; retryLabel?: string }) {
  return (
    <div className="workspace-load-error">
      <p className="field-error" role="alert">{message}</p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>{retryLabel}</Button>
    </div>
  );
}

/** The item header and note body, shown while an item page loads. */
export function ItemSkeleton() {
  return (
    <div className="workspace-item">
      <div className="workspace-item-header workspace-skeleton-header">
        <Skeleton /><Skeleton /><Skeleton /><Skeleton />
      </div>
      <div className="note-prose"><SkeletonLines /><SkeletonLines /></div>
    </div>
  );
}

// Tree rows at a few depths and widths, so the placeholder reads as a folder tree.
const treeRows = [[0, 62], [1, 74], [1, 58], [1, 80], [0, 54], [0, 70], [0, 48], [0, 66], [0, 76], [0, 52]] as const;

/**
 * The whole workspace while its folder tree loads: sidebar controls, tree rows, and an item.
 * It uses the shell's layout attributes, so full screen and a hidden sidebar don't jump on load.
 */
export function WorkspaceSkeleton({ fullscreen, sidebarHidden }: { fullscreen: boolean; sidebarHidden: boolean }) {
  return (
    <LoadingSkeleton label="Loading workspace…">
      <div className="workspace workspace-skeleton-shell" data-fullscreen={fullscreen || undefined} data-sidebar-hidden={sidebarHidden || undefined}>
        <div className="workspace-sidebar">
          <div className="workspace-sidebar-header"><Skeleton className="workspace-skeleton-icon" /><Skeleton className="workspace-skeleton-icon" /></div>
          <Skeleton className="workspace-skeleton-search" />
          <Skeleton className="workspace-skeleton-nav" />
          <Skeleton className="workspace-skeleton-heading" />
          <div className="workspace-skeleton-tree">
            {treeRows.map(([depth, width], index) => (
              <div key={index} className="workspace-skeleton-tree-row" style={{ paddingLeft: `${8 + depth * 14}px`, "--label-width": `${width}%` } as CSSProperties}>
                <Skeleton className="workspace-skeleton-tree-icon" />
                <Skeleton className="workspace-skeleton-tree-label" />
              </div>
            ))}
          </div>
        </div>
        <div className="workspace-pane">
          <div className="workspace-main"><ItemSkeleton /></div>
        </div>
      </div>
    </LoadingSkeleton>
  );
}
