"use client";

import { ArrowDown, ArrowRight, ArrowUp, Search, SearchX } from "lucide-react";
import type { ReactNode } from "react";
import { folderPath, useWorkspace } from "@/hooks/use-workspace";
import { useWorkspaceSwitcher } from "@/hooks/use-workspace-switcher";
import { Button } from "../ui/button";
import { ItemIcon, kindLabels } from "./item-icon";
import { ListSkeleton, LoadError } from "./skeleton";

/** Places the dialog outside the sidebar so the shortcut works even when the sidebar is hidden. */
export function QuickSwitcher({ children }: { children: (trigger: ReactNode) => ReactNode }) {
  const { folders } = useWorkspace();
  const { dialog, input, open, query, results, selected, status, error, show, close, navigate, onInputKey, changeQuery, setIndex, retry } = useWorkspaceSwitcher();
  const pending = status === "loading";
  const statusText = status === "success" ? `${results.length} ${results.length === 1 ? "result" : "results"}` : "";

  return (
    <>
      {children(
        <Button type="button" variant="outline" className="search-trigger workspace-search" aria-haspopup="dialog" aria-keyshortcuts="Meta+P Control+P" onClick={show}>
          <Search aria-hidden /> <span>Find notes</span> <kbd>⌘ P</kbd>
        </Button>,
      )}
      <dialog ref={dialog} className="command-dialog" aria-labelledby="workspace-switcher-title" onClose={close}
        onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
        <div className="command-panel">
          <h2 id="workspace-switcher-title" className="sr-only">Find notes, canvases, and files</h2>
          <div className="command-input">
            <div className="command-search">
              <Search size={18} aria-hidden />
              <input ref={input} type="search" role="combobox" aria-label="Search the workspace" placeholder="Search titles, text, and tags…"
                aria-autocomplete="list" aria-expanded={open} aria-controls="workspace-results"
                aria-activedescendant={results.length ? `workspace-result-${selected}` : undefined}
                value={query} maxLength={100} onKeyDown={onInputKey} onChange={(event) => changeQuery(event.target.value)} />
            </div>
            <Button variant="outline" size="sm" type="button" className="command-escape" onClick={() => dialog.current?.close()} aria-label="Close search">Esc</Button>
          </div>
          <div className="command-results">
            <div id="workspace-results" role="listbox" aria-label="Workspace results" aria-busy={pending}>
              {results.map((result, i) => {
                const path = folderPath(folders, result.folderId).map((folder) => folder.name).join(" / ");
                return (
                  <div id={`workspace-result-${i}`} key={result.id} role="option" aria-selected={i === selected}
                    onPointerMove={() => setIndex(i)} onMouseDown={(event) => event.preventDefault()} onClick={() => navigate(result.id)}>
                    <span className="command-result-copy">
                      <ItemIcon kind={result.kind} />
                      <span className="workspace-result-text">
                        <strong>{result.title}</strong>
                        <small>{path || "Workspace"}{result.snippet ? ` · ${result.snippet}` : ""}</small>
                      </span>
                      <span className="command-result-group">{kindLabels[result.kind]}</span>
                    </span>
                    <ArrowRight className="command-result-arrow" size={15} aria-hidden />
                  </div>
                );
              })}
            </div>
            {pending && <ListSkeleton label="Searching workspace…" />}
            {error && <LoadError message={error} onRetry={retry} />}
            {status === "success" && !results.length && (
              <div className="command-empty">
                <SearchX size={24} aria-hidden />
                <strong>{query.trim() ? "No matches found" : "No notes yet"}</strong>
                <span>{query.trim() ? `Nothing matched “${query.trim()}”.` : "Notes, canvases, and files you create appear here."}</span>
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
