"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

type Result = { title: string; group: string; href: string };

const pages: Result[] = [
  { title: "Home", group: "Page", href: "/" },
  { title: "Work", group: "Page", href: "/work" },
  { title: "Projects", group: "Page", href: "/projects" },
  { title: "Blog", group: "Page", href: "/writing" },
  { title: "Knowledge", group: "Page", href: "/knowledge" },
  { title: "Open source", group: "Page", href: "/open-source" },
  { title: "Resume", group: "Page", href: "/resume" },
];

type Lookup = { status: "loading" | "success" | "error"; results: Result[] };

export function useCommandMenu() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [lookup, setLookup] = useState<Lookup>({ status: "loading", results: [] });

  function show() {
    if (!dialog.current?.open) {
      setLookup({ status: "loading", results: [] });
      setQuery("");
      setIndex(0);
      setOpen(true);
      document.documentElement.classList.add("command-open");
      dialog.current?.showModal();
      input.current?.focus({ preventScroll: true });
    }
  }

  useEffect(() => {
    function onShortcut(event: globalThis.KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else show();
      }
    }
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  const term = query.trim().toLowerCase();
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Search request failed.");
        const results: Result[] = await response.json();
        if (!controller.signal.aborted) setLookup({ status: "success", results });
      } catch {
        if (!controller.signal.aborted) setLookup({ status: "error", results: [] });
      }
    }, term ? 120 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [term, open]);

  const results = [...pages.filter((item) => item.title.toLowerCase().includes(term)), ...lookup.results].slice(0, 15);
  const selected = Math.min(index, Math.max(results.length - 1, 0));

  useEffect(() => {
    if (open) document.getElementById(`result-${selected}`)?.scrollIntoView({ block: "nearest" });
  }, [open, selected]);

  function navigate(href: string) {
    dialog.current?.close();
    router.push(href);
  }

  function onInputKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      dialog.current?.close();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (results.length) setIndex((selected + (event.key === "ArrowDown" ? 1 : results.length - 1)) % results.length);
    }
    if (event.key === "Enter" && results[selected]) {
      event.preventDefault();
      navigate(results[selected].href);
    }
  }

  function changeQuery(value: string) {
    if (value.trim().toLowerCase() !== term) setLookup({ status: "loading", results: [] });
    setQuery(value);
    setIndex(0);
  }

  function close() {
    document.documentElement.classList.remove("command-open");
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  useEffect(() => () => document.documentElement.classList.remove("command-open"), []);

  return { dialog, input, trigger, open, query, results, selected, status: lookup.status, show, close, navigate, onInputKey, changeQuery, setIndex };
}
