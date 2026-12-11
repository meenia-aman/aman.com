"use client";

import { useCallback, useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent } from "react";

export type ArticleHeading = { id: string; text: string; depth: number };

/** A heading by its element id, or by `data-id`, which is how workspace note blocks are marked. */
function headingElement(id: string) {
  return document.getElementById(id) ?? document.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
}

export function useArticleOutline(headings: ArticleHeading[]) {
  const popoverId = useId();
  const rootRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const closeTimerRef = useRef(0);
  const lockTimerRef = useRef(0);
  const lockedTargetRef = useRef<string | null>(null);
  const pointerInsideRef = useRef(false);
  const dismissedUntilLeaveRef = useRef(false);
  const lastPointerTypeRef = useRef("mouse");

  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = 0;
    }
  }, []);

  const clearScrollLock = useCallback(() => {
    lockedTargetRef.current = null;
    if (lockTimerRef.current) {
      window.clearTimeout(lockTimerRef.current);
      lockTimerRef.current = 0;
    }
  }, []);

  const closePopover = useCallback((restoreFocus = false) => {
    clearCloseTimer();
    setOpen(false);
    setHoveredId(null);
    if (restoreFocus) {
      toggleRef.current?.focus({ preventScroll: true });
    }
  }, [clearCloseTimer]);

  // Track active section based on heading positions below the sticky header.
  useEffect(() => {
    if (headings.length < 2) return;

    let frame = 0;

    const updateActive = () => {
      frame = 0;
      if (lockedTargetRef.current) return;

      const elements = headings
        .map((heading) => ({ id: heading.id, element: headingElement(heading.id) }))
        .filter((item): item is { id: string; element: HTMLElement } => item.element !== null);

      if (!elements.length) return;

      const header = document.querySelector<HTMLElement>(".site-header-sticky");
      const activationTop = (header?.getBoundingClientRect().bottom ?? 70) + 56;
      const last = elements[elements.length - 1];
      const nearBottom =
        window.scrollY > 40 &&
        window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 24 &&
        last.element.getBoundingClientRect().top < window.innerHeight;

      if (nearBottom) {
        setActiveId(last.id);
        return;
      }

      let current: string | null = null;
      for (const { id, element } of elements) {
        if (element.getBoundingClientRect().top <= activationTop) {
          current = id;
        } else {
          break;
        }
      }

      if (!current && elements[0].element.getBoundingClientRect().top <= window.innerHeight * 0.65) {
        current = elements[0].id;
      }

      setActiveId(current);
    };

    const scheduleUpdate = () => {
      if (!frame) frame = window.requestAnimationFrame(updateActive);
    };

    updateActive();
    // Capturing on document also sees scrolling inside containers, such as the notes workspace pane.
    document.addEventListener("scroll", scheduleUpdate, { passive: true, capture: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });

    const prose = document.querySelector(".prose, .note-prose");
    const resizeObserver = prose ? new ResizeObserver(scheduleUpdate) : null;
    if (prose && resizeObserver) resizeObserver.observe(prose);

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      document.removeEventListener("scroll", scheduleUpdate, { capture: true });
      window.removeEventListener("resize", scheduleUpdate);
      resizeObserver?.disconnect();
    };
  }, [headings]);

  // Keep the hovered or active heading visible inside long outline popovers without scrolling the page.
  const syncTargetId = hoveredId ?? activeId;
  useEffect(() => {
    if (!open || !syncTargetId || !listRef.current) return;
    const container = listRef.current;
    const item = container.querySelector<HTMLElement>(`[data-outline-id="${CSS.escape(syncTargetId)}"]`);
    if (!item) return;

    const itemTop = item.offsetTop;
    const itemBottom = itemTop + item.offsetHeight;
    const viewTop = container.scrollTop;
    const viewBottom = viewTop + container.clientHeight;

    if (itemTop < viewTop + 8) {
      container.scrollTop = Math.max(0, itemTop - 8);
    } else if (itemBottom > viewBottom - 8) {
      container.scrollTop = itemBottom - container.clientHeight + 8;
    }
  }, [open, syncTargetId]);

  // Dismiss on Escape or outside tap.
  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (pointerInsideRef.current) dismissedUntilLeaveRef.current = true;
      const focusInside = !!rootRef.current?.contains(document.activeElement);
      closePopover(focusInside);
    }

    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        dismissedUntilLeaveRef.current = false;
        closePopover(false);
      }
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, closePopover]);

  useEffect(() => () => {
    clearCloseTimer();
    clearScrollLock();
  }, [clearCloseTimer, clearScrollLock]);

  const jumpToHeading = useCallback((id: string, focusTarget: boolean) => {
    const target = headingElement(id);
    if (!target) return;

    clearScrollLock();
    lockedTargetRef.current = id;
    setActiveId(id);

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });

    if (window.location.hash !== `#${id}`) {
      window.history.replaceState(null, "", `#${id}`);
    }

    if (focusTarget) {
      target.focus({ preventScroll: true });
    }

    const release = () => {
      document.removeEventListener("scrollend", release, { capture: true });
      window.removeEventListener("wheel", release);
      window.removeEventListener("touchstart", release);
      clearScrollLock();
    };

    document.addEventListener("scrollend", release, { once: true, capture: true });
    window.addEventListener("wheel", release, { once: true, passive: true });
    window.addEventListener("touchstart", release, { once: true, passive: true });
    lockTimerRef.current = window.setTimeout(release, reducedMotion ? 80 : 750);
  }, [clearScrollLock]);

  function onPointerDownRoot(event: React.PointerEvent<HTMLElement>) {
    lastPointerTypeRef.current = event.pointerType;
  }

  function onPointerEnterRoot(event: React.PointerEvent<HTMLElement>) {
    lastPointerTypeRef.current = event.pointerType;
    pointerInsideRef.current = true;
    clearCloseTimer();
    if (event.pointerType === "touch" || dismissedUntilLeaveRef.current) return;
    setOpen(true);
  }

  function onPointerLeaveRoot(event: React.PointerEvent<HTMLElement>) {
    pointerInsideRef.current = false;
    dismissedUntilLeaveRef.current = false;
    if (event.pointerType === "touch") return;
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
      setHoveredId(null);
    }, 140);
  }

  function onTickPointerEnter(id: string, pointerType: string) {
    lastPointerTypeRef.current = pointerType;
    if (pointerType === "touch") return;
    setHoveredId(id);
    if (!dismissedUntilLeaveRef.current) setOpen(true);
  }

  function onTickClick(event: MouseEvent<HTMLAnchorElement>, id: string) {
    event.preventDefault();
    if (lastPointerTypeRef.current === "touch" && !open) {
      setHoveredId(id);
      setOpen(true);
      return;
    }
    jumpToHeading(id, false);
  }

  function onPopoverLinkClick(event: MouseEvent<HTMLAnchorElement>, id: string) {
    event.preventDefault();
    const isKeyboard = event.detail === 0;
    jumpToHeading(id, isKeyboard);
    if (isKeyboard || lastPointerTypeRef.current === "touch") {
      closePopover(false);
    }
  }

  function onToggleClick() {
    dismissedUntilLeaveRef.current = false;
    if (open) {
      closePopover(false);
      return;
    }
    setOpen(true);
    window.requestAnimationFrame(() => {
      const targetSelector = activeId ? `[data-outline-id="${CSS.escape(activeId)}"]` : ".article-outline-link";
      listRef.current?.querySelector<HTMLAnchorElement>(targetSelector)?.focus({ preventScroll: true });
    });
  }

  function onRootBlur(event: FocusEvent<HTMLElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node) && !pointerInsideRef.current) {
      closePopover(false);
    }
  }

  function onPopoverKeyDown(event: KeyboardEvent<HTMLElement>) {
    const links = Array.from(listRef.current?.querySelectorAll<HTMLAnchorElement>(".article-outline-link") ?? []);
    if (!links.length) return;
    const index = links.indexOf(document.activeElement as HTMLAnchorElement);
    let next = index;
    if (event.key === "ArrowDown") next = index < 0 ? 0 : (index + 1) % links.length;
    else if (event.key === "ArrowUp") next = index < 0 ? links.length - 1 : (index - 1 + links.length) % links.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = links.length - 1;
    else return;
    event.preventDefault();
    links[next]?.focus({ preventScroll: true });
  }

  const activeIndex = activeId ? headings.findIndex((heading) => heading.id === activeId) : -1;

  return {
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
    onPopoverLinkHover: setHoveredId,
    onToggleClick,
    onRootBlur,
    onPopoverKeyDown,
  };
}
