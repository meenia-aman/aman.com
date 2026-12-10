export function text(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

export const commaList = (raw: string) => raw.split(",").map((value) => value.trim()).filter(Boolean);

export function linkList(raw: string) {
  return raw.split(/\r?\n/).filter((line) => line.trim()).map((line) => {
    const delimiter = line.indexOf("|");
    return delimiter < 0 ? { label: "", url: line.trim() }
      : { label: line.slice(0, delimiter).trim(), url: line.slice(delimiter + 1).trim() };
  });
}
export function linkText(links: { label: string; url: string }[]) {
  return links.map((link) => `${link.label} | ${link.url}`).join("\n");
}

export function toSlug(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 96).replace(/-$/, "");
}
import type { ChangeEvent } from "react";
import type { EditorState } from "./admin";

export type ControlEvent = ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>;

export function fieldProps(name: string, values: Record<string, string>, errors: EditorState["fields"], onChange: (event: ControlEvent) => void, hint = false) {
  const invalid = Boolean(errors?.[name]?.length);
  return {
    id: name,
    name,
    value: values[name] ?? "",
    onChange,
    "aria-invalid": invalid,
    "aria-describedby": [hint ? `${name}-hint` : "", invalid ? `${name}-error` : ""].filter(Boolean).join(" ") || undefined,
  };
}

