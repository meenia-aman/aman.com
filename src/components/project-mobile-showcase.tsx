"use client";

import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ContentLink } from "@/lib/content-model";
import { ContentAnchor } from "./content-anchor";
import { Stage, Tags } from "./entry-meta";

export type ProjectPeekItem = {
  id: string;
  slug: string;
  href: string;
  title: string;
  summary: string;
  label: string;
  period: string;
  tags: string[];
  links: ContentLink[];
  preview?: { src: string; width: number; height: number };
};

export function ProjectMobileShowcase({
  items,
  siteOrigin,
  children,
}: {
  items: ProjectPeekItem[];
  siteOrigin: string;
  children: ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);

  const activeIndex = activeSlug ? items.findIndex((item) => item.slug === activeSlug) : -1;
  const activeItem = activeIndex >= 0 ? items[activeIndex] : null;

  function clearTimer() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function finishClose(restoreFocus = false) {
    clearTimer();
    setClosing(false);
    setActiveSlug(null);
    document.documentElement.classList.remove("project-sheet-open");
    if (dialogRef.current?.open) dialogRef.current.close();
    if (restoreFocus) returnFocusRef.current?.focus({ preventScroll: true });
  }

  function openSheet(slug: string, trigger?: HTMLElement | null) {
    clearTimer();
    returnFocusRef.current = trigger ?? null;
    setClosing(false);
    setActiveSlug(slug);
    document.documentElement.classList.add("project-sheet-open");
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  }

  function requestClose(restoreFocus = true) {
    if (!activeSlug || closing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finishClose(restoreFocus);
      return;
    }
    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => finishClose(restoreFocus), 190);
  }

  function stepProject(delta: number) {
    if (activeIndex < 0 || items.length < 2) return;
    const nextIndex = (activeIndex + delta + items.length) % items.length;
    setActiveSlug(items[nextIndex].slug);
  }

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const mobileMedia = window.matchMedia("(max-width: 760px), (hover: none), (pointer: coarse)");
    let rafId = 0;

    function clearSpotlights() {
      if (!root) return;
      for (const card of root.querySelectorAll<HTMLElement>(".project-preview-card")) {
        delete card.dataset.spotlight;
      }
    }

    function updateSpotlight() {
      rafId = 0;
      if (!root || !mobileMedia.matches) {
        clearSpotlights();
        return;
      }
      const cards = Array.from(root.querySelectorAll<HTMLElement>(".project-preview-card"));
      if (!cards.length) return;

      const atTop = window.scrollY < 48;
      const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 48;
      let bestIndex = 0;

      if (atTop) {
        bestIndex = 0;
      } else if (atBottom) {
        bestIndex = cards.length - 1;
      } else {
        const focalY = window.innerHeight * 0.45;
        let bestDistance = Number.POSITIVE_INFINITY;
        cards.forEach((card, index) => {
          const rect = card.getBoundingClientRect();
          const centerY = rect.top + rect.height / 2;
          const distance = Math.abs(centerY - focalY);
          if (distance < bestDistance) {
            bestDistance = distance;
            bestIndex = index;
          }
        });
      }

      cards.forEach((card, index) => {
        card.dataset.spotlight = index === bestIndex ? "active" : "resting";
      });
    }

    function scheduleUpdate() {
      if (!rafId) rafId = window.requestAnimationFrame(updateSpotlight);
    }

    scheduleUpdate();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });
    mobileMedia.addEventListener("change", scheduleUpdate);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      mobileMedia.removeEventListener("change", scheduleUpdate);
      clearSpotlights();
    };
  }, [items.length]);

  useEffect(() => {
    return () => {
      clearTimer();
      document.documentElement.classList.remove("project-sheet-open");
    };
  }, []);

  function onContainerClick(event: React.MouseEvent<HTMLDivElement>) {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-quick-peek]");
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    const slug = button.dataset.quickPeek;
    if (slug) openSheet(slug, button);
  }

  return (
    <>
      <div
        ref={containerRef}
        className="project-cards project-cards-peek"
        onClick={onContainerClick}
      >
        {children}
      </div>

      <dialog
        ref={dialogRef}
        className="project-sheet-dialog"
        aria-labelledby={activeItem ? "project-sheet-title" : undefined}
        data-closing={closing || undefined}
        onClick={(event) => {
          if (event.target === event.currentTarget) requestClose(true);
        }}
        onCancel={(event) => {
          event.preventDefault();
          requestClose(true);
        }}
        onClose={() => {
          clearTimer();
          setClosing(false);
          setActiveSlug(null);
          document.documentElement.classList.remove("project-sheet-open");
        }}
      >
        {activeItem && (
          <div className="project-sheet-panel">
            <div className="project-sheet-handle" aria-hidden />
            <div className="project-sheet-topbar">
              <span className="project-sheet-count">
                {String(activeIndex + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}
              </span>
              <div className="project-sheet-controls">
                {items.length > 1 && (
                  <>
                    <button type="button" className="project-sheet-icon-btn" aria-label="Previous project" onClick={() => stepProject(-1)}>
                      <ChevronLeft size={16} aria-hidden />
                    </button>
                    <button type="button" className="project-sheet-icon-btn" aria-label="Next project" onClick={() => stepProject(1)}>
                      <ChevronRight size={16} aria-hidden />
                    </button>
                  </>
                )}
                <button type="button" className="project-sheet-icon-btn" aria-label="Close quick peek" onClick={() => requestClose(true)}>
                  <X size={16} aria-hidden />
                </button>
              </div>
            </div>

            {activeItem.preview && (
              <div className="project-sheet-media">
                <Image {...activeItem.preview} alt={activeItem.title} unoptimized />
              </div>
            )}

            <div className="project-sheet-body">
              <div className="project-sheet-badges">
                <Stage text={activeItem.label} />
                {activeItem.period && <span className="project-sheet-period">{activeItem.period}</span>}
              </div>
              <h2 id="project-sheet-title">{activeItem.title}</h2>
              <p className="project-sheet-summary">{activeItem.summary}</p>
              <Tags tags={activeItem.tags} />

              {activeItem.links.length > 0 && (
                <ul className="resource-links project-sheet-links">
                  {activeItem.links.map((link, idx) => (
                    <li key={`${link.url}-${idx}`}>
                      <ContentAnchor href={link.url} siteOrigin={siteOrigin}>
                        {link.label}<ArrowUpRight size={14} aria-hidden />
                      </ContentAnchor>
                    </li>
                  ))}
                </ul>
              )}

              <Link href={activeItem.href} className="project-sheet-cta" onClick={() => finishClose(false)}>
                Open case study<ArrowRight size={16} aria-hidden />
              </Link>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
