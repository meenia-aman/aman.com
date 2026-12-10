"use client";

import { Eye, FilePenLine } from "lucide-react";
import type { ChangeEvent, ClipboardEvent, ReactNode, Ref } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useMarkdownPreview } from "@/hooks/use-markdown-preview";
import { portableMarkdown } from "@/lib/obsidian";
import { markdownUrl } from "@/validation/url";
import { ArticleImage, MediaParagraph, type ImageSizes } from "./article-image";
import { ContentAnchor } from "./content-anchor";
import { MermaidDiagram } from "./mermaid";
import { Button } from "./ui/button";

export function MarkdownEditor({ siteOrigin, name, value, error, onChange, textareaRef, sizes, onPaste, controls }: {
  siteOrigin: string; name: string; value: string; error?: string[]; onChange: (event: ChangeEvent<HTMLTextAreaElement>) => void;
  textareaRef?: Ref<HTMLTextAreaElement>; sizes?: ImageSizes; onPaste?: (event: ClipboardEvent<HTMLTextAreaElement>) => void; controls?: ReactNode;
}) {
  const { preview, deferred, togglePreview } = useMarkdownPreview(value);
  return (
    <div className="markdown-editor">
      <div className="editor-toolbar">
        <label htmlFor={name}><FilePenLine size={16} aria-hidden /> Markdown</label>
        <div className="media-buttons">{controls}<Button type="button" variant="outline" size="sm" aria-pressed={preview} onClick={togglePreview}><Eye aria-hidden /> Live preview</Button></div>
      </div>
      <div className={preview ? "editor-grid is-split" : "editor-grid"}>
        <textarea ref={textareaRef} id={name} name={name} value={value} onChange={onChange} onPaste={onPaste} rows={18}
          maxLength={name === "bio" ? 40000 : 180000} spellCheck={false} aria-invalid={!!error}
          aria-describedby={error ? `${name}-error` : undefined} placeholder="Write in Markdown…" />
        {preview && (
          <div className="editor-preview prose" role="region" aria-label="Markdown preview" tabIndex={0}>
            {deferred.trim() ? <Markdown skipHtml remarkPlugins={[remarkGfm]}
              urlTransform={markdownUrl}
              components={{
                a: (props) => <ContentAnchor {...props} siteOrigin={siteOrigin} />,
                p: MediaParagraph,
                img: ({ src, alt }) => <ArticleImage src={src} alt={alt} sizes={sizes} />,
                pre: ({ node, children }) => {
                  const code = node?.children[0];
                  if (code?.type === "element" && code.properties.className instanceof Array && code.properties.className.includes("language-mermaid")) {
                    const source = code.children.map((child) => child.type === "text" ? child.value : "").join("");
                    return <MermaidDiagram source={source} />;
                  }
                  return <pre>{children}</pre>;
                },
              }}>{portableMarkdown(deferred)}</Markdown> : <p className="muted">Start writing to see a preview.</p>}
          </div>
        )}
      </div>
      {error && <p className="field-error" id={`${name}-error`} role="alert">{error.join(" ")}</p>}
    </div>
  );
}

