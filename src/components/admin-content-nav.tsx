import Link from "next/link";

export function AdminContentNav({ current }: { current: "content" | "blog" | "work" | "notes" }) {
  return (
    <nav className="admin-content-nav" aria-label="Content management">
      <Link href="/admin" aria-current={current === "content" ? "page" : undefined}>Content</Link>
      <Link href="/admin/blog" aria-current={current === "blog" ? "page" : undefined}>Blog</Link>
      <Link href="/admin/work" aria-current={current === "work" ? "page" : undefined}>Work</Link>
      <Link href="/admin/notes" aria-current={current === "notes" ? "page" : undefined}>Notes</Link>
    </nav>
  );
}
