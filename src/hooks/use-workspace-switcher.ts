"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { itemPath, workspaceApi } from "@/lib/workspace-client";
import type { SearchResultJson } from "@/lib/workspace";
import { workspaceRequestMessage } from "@/lib/workspace-request-error";

type Lookup = { status: "loading" | "success"; results: SearchResultJson[] } | { status: "error"; results: SearchResultJson[]; message: string };

/** ⌘P / Ctrl+P quick switcher over workspace search. */
export function useWorkspaceSwitcher() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [lookup, setLookup] = useState<Lookup>({ status: "loading", results: [] });
  const [attempt, setAttempt] = useState(0);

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
    // A newer load or unmount cancels this request instead of just ignoring its answer.
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const results = await workspaceApi<SearchResultJson[]>(`/api/admin/workspace/search?q=${encodeURIComponent(term)}`, "GET", undefined, { signal: controller.signal });
        if (!cancelled) setLookup({ status: "success", results });
      } catch (failure) {
        if (!cancelled) setLookup({ status: "error", results: [], message: workspaceRequestMessage(failure, "Search is unavailable right now.") });
      }
    }, term ? 150 : 0);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, term, attempt]);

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
    if (value.trim() === term) return;
    setIndex(0);
    setLookup({ status: "loading", results: [] });
  }

  function retry() {
    input.current?.focus({ preventScroll: true });
    setIndex(0);
    setLookup({ status: "loading", results: [] });
    setAttempt((current) => current + 1);
  }

  return {
    dialog, input, open, query, results, selected, status: lookup.status, error: lookup.status === "error" ? lookup.message : "",
    show, close: () => setOpen(false), navigate, onInputKey, changeQuery, setIndex, retry,
  };
}
