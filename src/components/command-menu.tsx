"use client";

import { ArrowDown, ArrowRight, ArrowUp, Search } from "lucide-react";
import { useCommandMenu } from "@/hooks/use-command-menu";
import { Button } from "./ui/button";

export function CommandMenu() {
  const { dialog, input, trigger, open, query, results, selected, status, show, close, navigate, onInputKey, changeQuery, setIndex } = useCommandMenu();
  const pending = status === "loading";
  return (
    <>
      <Button ref={trigger} type="button" variant="outline" className="search-trigger" aria-label="Search site" aria-haspopup="dialog" aria-keyshortcuts="Meta+K Control+K" onClick={show}>
        <Search aria-hidden /> <span>Search</span> <kbd>⌘ K</kbd>
      </Button>
      <dialog ref={dialog} className="command-dialog" aria-labelledby="command-title" onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }} onClose={close}>
        <div className="command-panel">
          <h2 id="command-title" className="sr-only">Search the site</h2>
          <div className="command-input">
            <Search size={20} aria-hidden />
            <input ref={input} type="search" role="combobox" aria-label="Search published content"
              placeholder="Search projects, articles, and notes…" aria-autocomplete="list" aria-expanded={open}
              aria-controls="command-results" aria-activedescendant={results.length ? `result-${selected}` : undefined}
              value={query} maxLength={100} onKeyDown={onInputKey} onChange={(event) => changeQuery(event.target.value)} />
            <Button variant="outline" size="sm" type="button" onClick={() => dialog.current?.close()} aria-label="Close search">Esc</Button>
          </div>
          <div className="command-results" id="command-results" role="listbox" aria-label="Search results" aria-busy={pending}>
            {results.map((result, i) => (
              <div id={`result-${i}`} key={result.href} role="option" aria-selected={i === selected}
                onPointerMove={() => setIndex(i)} onMouseDown={(event) => event.preventDefault()} onClick={() => navigate(result.href)}>
                <span><strong>{result.title}</strong><small>{result.group}</small></span><ArrowRight size={15} aria-hidden />
              </div>
            ))}
          </div>
          <p className="command-status" role="status">
            {pending ? "Searching…" : status === "error" ? "Content search is temporarily unavailable." : results.length ? `${results.length} results` : "No matching pages or entries."}
          </p>
          <div className="command-hints" aria-hidden><ArrowUp size={13} /><ArrowDown size={13} /> Navigate <kbd>Enter</kbd> Open</div>
        </div>
      </dialog>
    </>
  );
}
