import { z } from "zod";

const email = z.email();

export function safeUrl(raw: string) {
  if (/[\\\p{Cc}\s]/u.test(raw)) return false;
  if (raw.startsWith("/")) return !raw.startsWith("//");
  try {
    const url = new URL(raw);
    if (url.protocol === "mailto:") return email.safeParse(url.pathname).success && !url.search && !url.hash;
    return ["https:", "http:"].includes(url.protocol) && !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function markdownUrl(url: string, key: string) {
  if (key === "href" && url.startsWith("#")) return url;
  if (!safeUrl(url) || (key === "src" && url.startsWith("mailto:"))) return undefined;
  return url;
}
