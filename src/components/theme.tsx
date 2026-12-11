"use client";

import { ThemeProvider } from "next-themes";
import { Check, ChevronDown, Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useColorTheme } from "@/hooks/use-color-theme";

export const themeOptions = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
] as const;

export type ThemeValue = (typeof themeOptions)[number]["value"];

export function Theme({ children }: { children: ReactNode }) {
  return <ThemeProvider attribute="data-theme" defaultTheme="light" enableSystem disableTransitionOnChange>{children}</ThemeProvider>;
}

export function ThemeSelect() {
  const { value, setTheme } = useColorTheme();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const openMethod = useRef<"pointer" | "keyboard">("pointer");
  const current = themeOptions.find((option) => option.value === value) ?? themeOptions[1];
  const CurrentIcon = current.icon;

  useEffect(() => {
    if (!open) return;
    if (openMethod.current === "keyboard") {
      menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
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

  function choose(theme: ThemeValue, restoreFocus = false) {
    setTheme(theme);
    setOpen(false);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? []);
    if (!items.length) return;
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    let next = index;
    if (event.key === "ArrowDown") next = index < 0 ? 0 : (index + 1) % items.length;
    else if (event.key === "ArrowUp") next = index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;
    else return;
    event.preventDefault();
    items[next]?.focus({ preventScroll: true });
  }

  return (
    <div className="theme-menu" ref={root} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node)) setOpen(false);
    }}>
      <button
        ref={trigger}
        type="button"
        className="theme-trigger"
        aria-label={`Color theme: ${current.label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Color theme"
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
        <CurrentIcon size={17} aria-hidden />
        <ChevronDown size={11} className="theme-chevron" aria-hidden />
      </button>
      {open && (
        <div
          ref={menu}
          tabIndex={-1}
          className="theme-popover"
          role="menu"
          aria-label="Color theme"
          onKeyDown={onMenuKeyDown}
        >
          <p className="theme-popover-label" aria-hidden>Appearance</p>
          {themeOptions.map(({ value: optionValue, label, icon: Icon }) => (
            <button
              key={optionValue}
              type="button"
              role="menuitemradio"
              aria-checked={optionValue === value}
              className="theme-option"
              onClick={(event) => choose(optionValue, event.detail === 0)}
            >
              <Icon size={15} aria-hidden />
              <span>{label}</span>
              {optionValue === value && <Check size={14} className="theme-check" aria-hidden />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
