"use client";

import { MoreHorizontal } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export type MenuAction = { label: string; icon?: ReactNode; onSelect: () => void; destructive?: boolean };

/** A compact action menu for a tree row. Closes on Escape, outside clicks, and selection. */
export function RowMenu({ label, actions }: { label: string; actions: MenuAction[] }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLButtonElement>("[role=menuitem]")?.focus();
    function onPointer(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    window.addEventListener("pointerdown", onPointer);
    return () => window.removeEventListener("pointerdown", onPointer);
  }, [open]);

  function onKeyDown(event: React.KeyboardEvent) {
    const items = [...(root.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ?? [])];
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "Escape") {
      event.stopPropagation();
      setOpen(false);
      button.current?.focus();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      items[(index + (event.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
    }
  }

  return (
    <div ref={root} className="row-menu" onKeyDown={onKeyDown}>
      <button ref={button} type="button" className="row-menu-trigger" aria-label={label} aria-haspopup="menu"
        aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        <MoreHorizontal size={15} aria-hidden />
      </button>
      {open && (
        <div id={id} role="menu" className="row-menu-list" aria-label={label}>
          {actions.map((action) => (
            <button key={action.label} type="button" role="menuitem" data-destructive={action.destructive || undefined}
              onClick={() => {
                setOpen(false);
                action.onSelect();
              }}>
              {action.icon}{action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
