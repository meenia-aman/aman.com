import "server-only";
import GithubSlugger from "github-slugger";
import { isSpecialLang } from "shiki";
import { codeToHtml } from "shiki/bundle/full";
import { MarkdownAsync } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Element, Root, RootContent } from "hast";
import { portableMarkdown } from "@/lib/obsidian";
import { siteUrl } from "@/lib/site";
import { markdownUrl } from "@/validation/url";
import { ArticleImage, MediaParagraph, type ImageSizes } from "./article-image";
import { ArticleOutline, type ArticleHeading } from "./article-outline";
import { ContentAnchor } from "./content-anchor";
import { MermaidDiagram } from "./mermaid";

function nodeText(node: Root | RootContent): string {
  if (node.type === "text") return node.value;
  return "children" in node ? node.children.map(nodeText).join("") : "";
}

function collectHeadings(headings: ArticleHeading[]) {
  return () => (tree: Root) => {
    const slugger = new GithubSlugger();
    function visit(node: Root | RootContent) {
      if (node.type === "element" && ["h1", "h2", "h3"].includes(node.tagName)) {
        const text = nodeText(node).trim();
        if (text) {
          const id = `heading-${slugger.slug(text) || headings.length + 1}`;
          node.properties.id = id;
          headings.push({ id, text, depth: Math.max(2, Number(node.tagName.slice(1))) });
        }
      }
      if ("children" in node) node.children.forEach(visit);
    }
    visit(tree);
  };
}

function blockCode(node?: Element) {
  const code = node?.children.find((child): child is Element => child.type === "element" && child.tagName === "code");
  if (!code) return;
  const classes = code.properties.className;
  const className = Array.isArray(classes) ? classes.find((value) => String(value).startsWith("language-")) : "";
  return { language: String(className ?? "").slice(9).toLowerCase(), text: nodeText(code).replace(/\n$/, "") };
}

async function renderMarkdown(source: string, headings: ArticleHeading[], sizes?: ImageSizes) {
  const origin = siteUrl().origin;
  return MarkdownAsync({
    children: portableMarkdown(source),
    skipHtml: true,
    urlTransform: markdownUrl,
    remarkPlugins: [remarkGfm],
    rehypePlugins: [collectHeadings(headings)],
    components: {
      a: (props) => <ContentAnchor {...props} siteOrigin={origin} />,
      h1: ({ id, children }) => <h2 id={id} tabIndex={id ? -1 : undefined}>{children}</h2>,
      h2: ({ id, children }) => <h2 id={id} tabIndex={id ? -1 : undefined}>{children}</h2>,
      h3: ({ id, children }) => <h3 id={id} tabIndex={id ? -1 : undefined}>{children}</h3>,
      p: MediaParagraph,
      img: ({ src, alt }) => <ArticleImage src={src} alt={alt} sizes={sizes} />,
      table: ({ children }) => <div className="table-scroll" tabIndex={0} role="region" aria-label="Scrollable table"><table>{children}</table></div>,
      pre: async ({ node, children }) => {
        const block = blockCode(node);
        if (!block?.language) return <pre tabIndex={0}>{children}</pre>;
        if (block.language === "mermaid") return <MermaidDiagram source={block.text} />;
        if (isSpecialLang(block.language) || block.text.length > 24_000) return <pre tabIndex={0}>{children}</pre>;
        try {
          const html = await codeToHtml(block.text, {
            lang: block.language,
            themes: { light: "github-light", dark: "github-dark" },
            defaultColor: false,
          });
          return <div className="code-frame" tabIndex={0} aria-label={`${block.language} code`} role="region" dangerouslySetInnerHTML={{ __html: html }} />;
        } catch {
          return <pre tabIndex={0}>{children}</pre>;
        }
      },
    },
  });
}

export async function PublicMarkdown({ source, toc = false, sizes }: { source: string; toc?: boolean; sizes?: ImageSizes }) {
  const headings: ArticleHeading[] = [];
  const markdown = await renderMarkdown(source, headings, sizes);
  return (
    <>
      {toc && headings.length > 1 && (
        <>
          <nav className="toc" aria-label="On this page">
            <h2>On this page</h2>
            <ul>{headings.map((heading) => <li key={heading.id} className={heading.depth === 3 ? "toc-sub" : undefined}><a href={`#${heading.id}`}>{heading.text}</a></li>)}</ul>
          </nav>
          <ArticleOutline headings={headings} />
        </>
      )}
      <div className="prose">{markdown}</div>
    </>
  );
}

