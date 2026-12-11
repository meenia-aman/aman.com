"use client";

import { ArrowUp } from "lucide-react";

export function BackToTop() {
  function scrollToTop() {
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    window.scrollTo({ top: 0, behavior });
  }

  return (
    <button type="button" className="site-footer-top" onClick={scrollToTop}>
      Back to top<ArrowUp size={13} aria-hidden />
    </button>
  );
}
