"use client";

import { useState } from "react";

export function useShareArticle() {
  const [copied, setCopied] = useState(false);
  const [fallback, setFallback] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setFallback("");
    } catch {
      setCopied(false);
      setFallback(window.location.href);
    }
  }

  return { copied, fallback, copy };
}
