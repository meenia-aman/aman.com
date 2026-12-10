import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/site-chrome";
import { ThemeSelect } from "@/components/theme";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="site-header">
        <div className="site-width admin-header"><Brand name="Site admin" /><div><Link href="/">View site</Link><ThemeSelect /></div></div>
      </header>
      <main id="main" tabIndex={-1} className="site-width admin-main">{children}</main>
    </>
  );
}
