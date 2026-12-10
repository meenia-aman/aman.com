"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { itemPath, workspaceApi } from "@/lib/workspace-client";
import type { SearchResultJson } from "@/lib/workspace";

type Lookup = { status: "loading" | "success" | "error"; results: SearchResultJson[] };

/** ⌘P / Ctrl+P quick switcher over workspace search. */
export function useWorkspaceSwitcher() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [lookup, setLookup] = useState<Lookup>({ status: "loading", results: [] });

  function show() {
    if (dialog.current?.open) return;
    setLookup({ status: "loading", results: [] });
    setQuery("");
    setIndex(0);
    setOpen(true);
    dialog.current?.showModal();
    input.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    function onShortcut(event: globalThis.KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === "p") {
        event.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else show();
      }
    }
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  const term = query.trim();
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const results = await workspaceApi<SearchResultJson[]>(`/api/admin/workspace/search?q=${encodeURIComponent(term)}`);
        if (!cancelled) setLookup({ status: "success", results });
      } catch {
        if (!cancelled) setLookup({ status: "error", results: [] });
      }
    }, term ? 150 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, term]);

  const results = lookup.results;
  const selected = Math.min(index, Math.max(results.length - 1, 0));

  function navigate(id: string) {
    dialog.current?.close();
    router.push(itemPath(id));
  }

  function onInputKey(event: KeyboardEvent<HTMLInputElement>) {
    // A search field's first Escape would only clear the text; close the switcher instead.
    if (event.key === "Escape") {
      event.preventDefault();
      dialog.current?.close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (results.length) setIndex((selected + (event.key === "ArrowDown" ? 1 : results.length - 1)) % results.length);
    } else if (event.key === "Enter" && results[selected]) {
      event.preventDefault();
      navigate(results[selected].id);
    }
  }

  function changeQuery(value: string) {
    setQuery(value);
    setIndex(0);
    setLookup((current) => ({ ...current, status: "loading" }));
  }

  return { dialog, input, open, query, results, selected, status: lookup.status, show, close: () => setOpen(false), navigate, onInputKey, changeQuery, setIndex };
}
