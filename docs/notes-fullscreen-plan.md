# Notes: full-screen layout, collapsible sidebar, and preview mode

Goal: make `/admin/notes` work like a desktop notes app (Obsidian-style). A fixed sidebar on the left holds the folder tree. The main pane on the right scrolls on its own. You can hide the sidebar to focus on one note or canvas, and open any note or canvas in a read-only preview.

## Part A: full-screen shell and sidebar

Files: `src/app/admin/notes/layout.tsx`, `src/components/workspace/workspace-shell.tsx`, a new `src/hooks/use-workspace-layout.ts`, and the workspace layout rules in `src/app/globals.css`.

1. **Full-screen toggle.** A button in the sidebar header (and a keyboard shortcut) switches the workspace to fill the whole browser window. It covers the site header and the admin tabs. The choice is saved in a cookie, so the server renders the same layout and the page doesn't flash on load. Exiting restores the normal admin page.
2. **Two independent scroll areas.** In full screen, the sidebar is `100dvh` tall and scrolls only its own tree. The main pane scrolls only its content. Scrolling a long note or panning a canvas never moves the sidebar. The normal (non-full-screen) layout also keeps the sidebar pinned.
3. **Collapsible sidebar.** A "Hide sidebar" button in the sidebar header and `⌘\` / `Ctrl+\` hide the sidebar. When it's hidden, a small "Show sidebar" button stays at the top left of the main pane. The state is saved in the same cookie. `⌘P` quick switcher keeps working while the sidebar is hidden.
4. **Canvases fill the pane.** In full screen, a canvas uses all the height left under the item header, instead of a fixed `100dvh - 290px`.
5. **Small screens (< 860px).** The sidebar becomes a drawer over the content, closed by default, with a backdrop that closes it.

## Part B: read-only preview

Files: `src/components/workspace/item-view.tsx`, `src/components/workspace/note/note-editor.tsx`, `src/components/workspace/canvas-editor.tsx`, the drawing canvas component and hook, `src/hooks/use-canvas-editor.ts`, and a new preview CSS block in `src/app/globals.css`.

1. **Edit / Preview switch** in the item header for notes and canvases, plus `⌘E` / `Ctrl+E`. The mode is kept in the URL (`?view=preview`), so a link or reload reopens the note in preview.
2. **Note preview** shows the document as it will read: headings, lists, callouts, toggles, code, rendered Mermaid diagrams, images, canvas previews, and embedded notes. Nothing can be edited. The editor's toolbar, placeholders, and block controls are hidden. Switching modes keeps the same document in memory, so there is no reload. Pending edits are saved first.
3. **Canvas preview** opens Excalidraw in view mode. You can pan and zoom but not draw, and nothing is saved.
4. A note the editor couldn't load safely (the "blocked" state) stays read-only in both modes.

## Rules for both parts

- Part A owns the shell and layout CSS. Part B owns the item views and editors. Neither edits the other's files. In `globals.css`, Part A edits only the existing workspace layout rules. Part B only appends a new `/* Notes preview */` block.
- Autosave, conflict handling, and the R2 save flow stay unchanged.
- `npm run typecheck` and `npm run lint` must pass.

## Out of scope for now

General responsive fixes for the rest of the site, a resizable sidebar, and tabs for open notes.
