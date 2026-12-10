"use client";

import { Check, Copy } from "lucide-react";
import { useShareArticle } from "@/hooks/use-share-article";
import { Button } from "./ui/button";

export function ShareArticle() {
  const { copied, fallback, copy } = useShareArticle();

  return (
    <div className="share-article">
      <Button type="button" size="sm" variant="outline" onClick={copy}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}{copied ? "Copied" : "Copy link"}
      </Button>
      <span className="sr-only" role="status">{copied ? "Article link copied." : ""}</span>
      {fallback && <input aria-label="Article link" readOnly value={fallback} onFocus={(event) => event.target.select()} />}
    </div>
  );
}
