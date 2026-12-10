"use client";

import { useEffect, useId, useState } from "react";
import { useTheme } from "next-themes";

export function useMermaidDiagram(source: string) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const { resolvedTheme } = useTheme();
  const [result, setResult] = useState<{ source: string; theme?: string; svg?: string }>();

  useEffect(() => {
    let active = true;
    void import("mermaid").then(async ({ default: mermaid }) => {
      if (!active) return;
      mermaid.initialize({
        startOnLoad: false, securityLevel: "strict", htmlLabels: false,
        theme: resolvedTheme === "dark" ? "dark" : "neutral",
        maxTextSize: 10_000, maxEdges: 150, suppressErrorRendering: true,
        secure: ["secure", "securityLevel", "startOnLoad", "maxTextSize", "maxEdges", "suppressErrorRendering", "htmlLabels", "flowchart"],
      });
      const { svg } = await mermaid.render(`diagram-${id}`, source);
      if (active) setResult({ source, theme: resolvedTheme, svg });
    }).catch(() => {
      if (active) setResult({ source, theme: resolvedTheme });
    });
    return () => { active = false; };
  }, [source, id, resolvedTheme]);

  const rendered = result?.source === source && result.theme === resolvedTheme;
  if (!rendered) return { status: "loading" } as const;
  if (!result.svg) return { status: "error" } as const;
  return { status: "success", svg: result.svg } as const;
}
