"use client";

import { useArticleOutline, type ArticleHeading } from "@/hooks/use-article-outline";

export type { ArticleHeading };

export function ArticleOutline({ headings }: { headings: ArticleHeading[] }) {
  const {
    rootRef,
    listRef,
    toggleRef,
    popoverId,
    open,
    activeId,
    hoveredId,
    activeIndex,
    onPointerDownRoot,
    onPointerEnterRoot,
    onPointerLeaveRoot,
    onTickPointerEnter,
    onTickClick,
    onPopoverLinkClick,
    onPopoverLinkHover,
    onToggleClick,
    onRootBlur,
    onPopoverKeyDown,
  } = useArticleOutline(headings);

  if (headings.length < 2) return null;

  const minDepth = Math.min(...headings.map((heading) => heading.depth));

  return (
    <aside
      ref={rootRef}
      className="article-outline"
      data-open={open || undefined}
      aria-label="Article sections"
      onPointerDown={onPointerDownRoot}
      onPointerEnter={onPointerEnterRoot}
      onPointerLeave={onPointerLeaveRoot}
      onBlur={onRootBlur}
    >
      <button
        ref={toggleRef}
        type="button"
        className="article-outline-toggle"
        aria-label="Article outline"
        aria-expanded={open}
        aria-controls={popoverId}
        onClick={onToggleClick}
      >
        Outline
      </button>

      <div className="article-outline-ticks" aria-hidden="true">
        {headings.map((heading) => {
          const level = heading.depth - minDepth;
          const isActive = heading.id === activeId;
          const isHovered = heading.id === hoveredId;
          return (
            <a
              key={heading.id}
              href={`#${heading.id}`}
              tabIndex={-1}
              className="article-outline-tick"
              data-level={level}
              data-active={isActive || undefined}
              data-hovered={isHovered || undefined}
              onPointerEnter={(event) => onTickPointerEnter(heading.id, event.pointerType)}
              onClick={(event) => onTickClick(event, heading.id)}
            >
              <span className="article-outline-bar" />
            </a>
          );
        })}
      </div>

      <nav
        id={popoverId}
        className="article-outline-popover"
        aria-label="Article outline"
        inert={!open}
        onKeyDown={onPopoverKeyDown}
      >
        <div className="article-outline-header">
          <span>On this page</span>
          <span>
            {activeIndex >= 0 ? `${activeIndex + 1} / ${headings.length}` : `${headings.length} sections`}
          </span>
        </div>
        <ul ref={listRef} className="article-outline-list">
          {headings.map((heading) => {
            const level = heading.depth - minDepth;
            const isActive = heading.id === activeId;
            const isHovered = heading.id === hoveredId;
            return (
              <li key={heading.id}>
                <a
                  href={`#${heading.id}`}
                  className="article-outline-link"
                  data-outline-id={heading.id}
                  data-level={level}
                  data-active={isActive || undefined}
                  data-hovered={isHovered || undefined}
                  aria-current={isActive ? "location" : undefined}
                  onPointerEnter={() => onPopoverLinkHover(heading.id)}
                  onFocus={() => onPopoverLinkHover(heading.id)}
                  onClick={(event) => onPopoverLinkClick(event, heading.id)}
                >
                  <span className="article-outline-dot" aria-hidden="true" />
                  <span className="article-outline-text">{heading.text}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
