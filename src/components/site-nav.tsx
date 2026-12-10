"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";

const links = [
  { href: "/", label: "Home" },
  { href: "/work", label: "Work" },
  { href: "/projects", label: "Projects" },
  { href: "/writing", label: "Blog" },
  { href: "/knowledge", label: "Knowledge" },
  { href: "/resume", label: "Resume" },
];

export function SiteNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="main-nav">
      {links.map(({ href, label }) => {
        const selected = href === "/" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
        return <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} data-active={selected || undefined}>{label}</Link>;
      })}
    </nav>
  );
}
