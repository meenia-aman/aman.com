"use client";

import { ArrowDown, ArrowRight, ArrowUp, LoaderCircle, Search, SearchX, X } from "lucide-react";
import { useCommandMenu } from "@/hooks/use-command-menu";
import { Button } from "./ui/button";

export function CommandMenu() {
  const { dialog, input, trigger, open, query, results, selected, status, show, close, navigate, onInputKey, changeQuery, setIndex } = useCommandMenu();
  const pending = status === "loading";
  const trimmedQuery = query.trim();
  const statusText = pending
    ? "Searching…"
    : status === "error"
      ? "Content search is temporarily unavailable."
      : results.length
        ? `${results.length} ${results.length === 1 ? "result" : "results"}`
        : "No results";

  return (
    <>
      <Button ref={trigger} type="button" variant="outline" className="search-trigger" aria-label="Search site" aria-haspopup="dialog" aria-keyshortcuts="Meta+K Control+K" onClick={show}>
        <Search size={18} strokeWidth={2.1} aria-hidden /> <span>Search</span> <kbd>⌘ K</kbd>
      </Button>
      <dialog ref={dialog} className="command-dialog" aria-labelledby="command-title" onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }} onClose={close}>
        <div className="command-panel">
          <h2 id="command-title" className="sr-only">Search the site</h2>
          <div className="command-input">
            <div className="command-search">
              <Search size={18} aria-hidden />
              <input ref={input} type="search" role="combobox" aria-label="Search published content"
                placeholder="Search projects, articles, and notes…" aria-autocomplete="list" aria-expanded={open}
                aria-controls="command-results" aria-activedescendant={results.length ? `result-${selected}` : undefined}
                value={query} maxLength={100} onKeyDown={onInputKey} onChange={(event) => changeQuery(event.target.value)} />
              {query && (
                <button type="button" className="command-clear" aria-label="Clear search" onClick={() => {
                  changeQuery("");
                  input.current?.focus();
                }}>
                  <X size={14} aria-hidden />
                </button>
              )}
            </div>
            <Button variant="outline" size="sm" type="button" className="command-escape" onClick={() => dialog.current?.close()} aria-label="Close search">Esc</Button>
            <Button variant="outline" size="sm" type="button" className="command-close" onClick={() => dialog.current?.close()} aria-label="Close search"><X size={16} aria-hidden /></Button>
          </div>
          <div className="command-results" id="command-results" role="listbox" aria-label="Search results" aria-busy={pending}>
            {results.map((result, i) => (
              <div id={`result-${i}`} key={result.href} role="option" aria-selected={i === selected}
                onPointerMove={() => setIndex(i)} onMouseDown={(event) => event.preventDefault()} onClick={() => navigate(result.href)}>
                <span className="command-result-copy">
                  <strong>{result.title}</strong>
                  <span className="command-result-group">{result.group}</span>
                </span>
                <ArrowRight className="command-result-arrow" size={15} aria-hidden />
              </div>
            ))}
            {!results.length && (
              <div className="command-empty">
                {pending ? <LoaderCircle className="command-spinner" size={22} aria-hidden /> : <SearchX size={24} aria-hidden />}
                <strong>{pending ? "Searching…" : trimmedQuery ? "No matches found" : "Nothing published yet"}</strong>
                <span>{pending ? "Looking through projects, articles, and notes." : trimmedQuery ? `Nothing matched “${trimmedQuery}”. Try a different term.` : "Published pages and entries will appear here."}</span>
              </div>
            )}
          </div>
          <div className="command-footer">
            <p className="command-status" role="status">{statusText}</p>
            <div className="command-hints" aria-hidden>
              <span><ArrowUp size={12} /><ArrowDown size={12} /> Navigate</span>
              <span><kbd>↵</kbd> Open</span>
              <span><kbd>esc</kbd> Close</span>
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}
