import { FileText, Paperclip, PenTool } from "lucide-react";
import type { WorkspaceItemKind } from "@/lib/workspace";

const icons = { note: FileText, canvas: PenTool, file: Paperclip } as const;
export const kindLabels: Record<WorkspaceItemKind, string> = { note: "Note", canvas: "Canvas", file: "File" };

export function ItemIcon({ kind, className, size = 15 }: { kind: WorkspaceItemKind; className?: string; size?: number }) {
  const Icon = icons[kind];
  return <Icon size={size} aria-hidden className={className} />;
}
