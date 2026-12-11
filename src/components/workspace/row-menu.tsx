"use client";

import { MoreHorizontal } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export type MenuAction = { label: string; icon?: ReactNode; onSelect: (trigger: HTMLButtonElement) => void; destructive?: boolean };

/** A compact action menu for a tree row or toolbar. Closes on Escape, outside clicks, and selection. */
export function RowMenu({ label, actions, trigger }: { label: string; actions: MenuAction[]; trigger?: ReactNode }) {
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
      <button ref={button} type="button" className={trigger ? "row-menu-trigger row-menu-trigger-text" : "row-menu-trigger"}
        aria-label={trigger ? undefined : label} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        {trigger ?? <MoreHorizontal size={15} aria-hidden />}
      </button>
      {open && (
        <div id={id} role="menu" className="row-menu-list" aria-label={label}>
          {actions.map((action) => (
            <button key={action.label} type="button" role="menuitem" data-destructive={action.destructive || undefined}
              onClick={() => {
                setOpen(false);
                if (button.current) action.onSelect(button.current);
              }}>
              {action.icon}{action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
