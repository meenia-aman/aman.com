import type { ComponentPropsWithoutRef } from "react";
import type { ExtraProps } from "react-markdown";

export const newTabHintId = "content-link-new-tab";

function isExternalWebLink(href: string, siteOrigin: string) {
  try {
    const url = new URL(href, siteOrigin);
    return (url.protocol === "https:" || url.protocol === "http:") && url.origin !== siteOrigin;
  } catch {
    return false;
  }
}

type Props = ComponentPropsWithoutRef<"a"> & ExtraProps & { siteOrigin: string };

export function ContentAnchor({ siteOrigin, href, "aria-describedby": describedBy, ...props }: Props) {
  delete props.node;
  if (!href || !isExternalWebLink(href, siteOrigin)) {
    return <a {...props} href={href} aria-describedby={describedBy} />;
  }
  return <a {...props} href={href} target="_blank" rel="noopener noreferrer"
    aria-describedby={describedBy ? `${describedBy} ${newTabHintId}` : newTabHintId} />;
}
