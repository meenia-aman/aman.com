import "@fontsource-variable/instrument-sans/wght.css";
import "@fontsource-variable/instrument-sans/wght-italic.css";
import "@fontsource-variable/source-serif-4/wght.css";
import "@fontsource-variable/source-serif-4/wght-italic.css";
import "./globals.css";
import "./icons.css";
import type { Metadata } from "next";
import { newTabHintId } from "@/components/content-anchor";
import { Theme } from "@/components/theme";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: { default: "Aman Meenia", template: "%s · Aman Meenia" },
  alternates: { types: { "application/rss+xml": "/feed.xml" } },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Theme>
          <a className="skip-link" href="#main">Skip to content</a>
          <span id={newTabHintId} hidden>Opens in a new tab</span>
          {children}
        </Theme>
      </body>
    </html>
  );
}
