"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

export type FilterSelectOption = { value: string; label: string };

type FilterSelectProps = {
  name: string;
  label: string;
  menuLabel: string;
  options: FilterSelectOption[];
  defaultValue?: string;
};

export function FilterSelect({ name, label, menuLabel, options, defaultValue = "" }: FilterSelectProps) {
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const openMethod = useRef<"pointer" | "keyboard">("pointer");
  const listId = useId();
  const selected = options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    if (openMethod.current === "keyboard") {
      menu.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
    } else {
      menu.current?.focus({ preventScroll: true });
    }

    function onPointerDown(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus({ preventScroll: true });
      }
    }
    function onScroll() {
      setOpen(false);
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll);
    };
  }, [open]);

  function choose(next: string, restoreFocus = false) {
    setValue(next);
    setOpen(false);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? []);
    if (!items.length) return;
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    let next = index;
    if (event.key === "ArrowDown") next = index < 0 ? 0 : (index + 1) % items.length;
    else if (event.key === "ArrowUp") next = index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;
    else if (event.key === "Enter" || event.key === " ") {
      if (index < 0) return;
      event.preventDefault();
      items[index]?.click();
      return;
    } else if (event.key === "Tab") {
      setOpen(false);
      return;
    } else return;
    event.preventDefault();
    items[next]?.focus({ preventScroll: true });
  }

  return (
    <div
      className="filter-select"
      ref={root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setOpen(false);
      }}
    >
      <input type="hidden" name={name} value={value} />
      <button
        ref={trigger}
        type="button"
        className="filter-select-trigger"
        aria-label={`${label}: ${selected?.label ?? ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={(event) => {
          openMethod.current = event.detail === 0 ? "keyboard" : "pointer";
          setOpen((isOpen) => !isOpen);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            openMethod.current = "keyboard";
            setOpen(true);
          }
        }}
      >
        <span className="filter-select-value">{selected?.label}</span>
        <ChevronDown size={14} className="filter-select-chevron" aria-hidden />
      </button>
      {open && (
        <div
          ref={menu}
          tabIndex={-1}
          id={listId}
          className="filter-select-menu"
          role="listbox"
          aria-label={label}
          onKeyDown={onMenuKeyDown}
        >
          <p className="filter-select-menu-label" aria-hidden>{menuLabel}</p>
          {options.map((option) => (
            <button
              key={option.value || "all"}
              type="button"
              role="option"
              aria-selected={option.value === value}
              className="filter-select-option"
              onClick={(event) => choose(option.value, event.detail === 0)}
            >
              <span className="filter-select-option-label">{option.label}</span>
              {option.value === value && <Check size={14} className="filter-select-check" aria-hidden />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
