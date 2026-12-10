import { entryRepository } from "@/repositories/entries";
import { ExternalLink, Plus } from "lucide-react";
import Link from "next/link";
import { AdminContentNav } from "@/components/admin-content-nav";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/admin";
import { formatDate } from "@/lib/content-model";

export default async function BlogDashboard({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  await requireAdmin();
  const [{ deleted }, articles] = await Promise.all([
    searchParams,
    entryRepository.listAdminArticles(),
  ]);

  return (
    <>
      <AdminContentNav current="blog" />
      <header className="admin-heading">
        <div><h1>Blog</h1><p className="muted">Write, import, and publish articles.</p></div>
        <Button asChild><Link href="/admin/entries/new?kind=article"><Plus aria-hidden />New article</Link></Button>
      </header>
      {deleted && <p className="form-success" role="status">Entry deleted.</p>}
      {articles.length ? <div className="admin-table-wrap" tabIndex={0} role="region" aria-label="Blog articles">
        <table className="admin-table">
          <thead><tr><th scope="col">Title</th><th scope="col">Category</th><th scope="col">Publication date</th><th scope="col">Status</th><th scope="col">Public page</th></tr></thead>
          <tbody>{articles.map((article) => <tr key={article.id}>
            <th scope="row"><Link href={`/admin/entries/${article.id}`}>{article.title}</Link></th>
            <td>{article.category}</td><td>{article.date && <time dateTime={article.date}>{formatDate(article.date, true)}</time>}</td>
            <td><span className={`status-pill status-${article.status}`}>{article.status}</span></td>
            <td>{article.status === "published" && <Link href={`/writing/${article.slug}`} aria-label={`Open ${article.title}`}><ExternalLink size={16} aria-hidden /></Link>}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="empty-state">No articles yet.</p>}
    </>
  );
}
