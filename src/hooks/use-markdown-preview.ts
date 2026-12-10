"use client";

import { useDeferredValue, useState } from "react";

export function useMarkdownPreview(value: string) {
  const [preview, setPreview] = useState(true);
  const deferred = useDeferredValue(value);
  return { preview, deferred, togglePreview: () => setPreview((current) => !current) };
}
