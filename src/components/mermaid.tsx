"use client";

import { useMermaidDiagram } from "@/hooks/use-mermaid-diagram";

export function MermaidDiagram({ source }: { source: string }) {
  const result = useMermaidDiagram(source);
  return (
    <figure className="diagram">
      {result.status === "success" ? (
        // The SVG is rendered as an isolated image, so generated markup stays outside the page DOM.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(result.svg)}`} alt="Technical diagram. Open Diagram source for its text representation." />
      ) : <p role="status">{result.status === "error" ? "Diagram could not be rendered." : "Loading diagram…"}</p>}
      <details open={result.status === "error" ? true : undefined}><summary>Diagram source</summary><pre><code>{source}</code></pre></details>
    </figure>
  );
}
