import { entryRepository } from "@/repositories/entries";
import { ExternalLink, Plus } from "lucide-react";
import Link from "next/link";
import { AdminContentNav } from "@/components/admin-content-nav";
import { FilterSelect } from "@/components/filter-select";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/admin";
import { categories, entryPath, editableKinds, statuses } from "@/lib/content-model";
import { logout } from "./actions/account";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ kind?: string; status?: string; deleted?: string }> }) {
  await requireAdmin();
  const filter = await searchParams;
  const content = await entryRepository.listAdminContent();
  const filtered = content.filter((entry) => (!filter.kind || entry.kind === filter.kind) && (!filter.status || entry.status === filter.status));
  const kindOptions = [{ value: "", label: "All types" }, ...editableKinds.filter((kind) => kind !== "article").map((kind) => ({ value: kind, label: categories[kind].label }))];
  const statusOptions = [{ value: "", label: "All statuses" }, ...statuses.map((status) => ({ value: status, label: status[0].toUpperCase() + status.slice(1) }))];

  return (
    <>
      <AdminContentNav current="content" />
      <header className="admin-heading">
        <div><h1>Content</h1><p className="muted">Manage what appears on the public site.</p></div>
        <div className="admin-actions">
          <Button asChild variant="outline"><Link href="/admin/profile">Edit profile</Link></Button>
          <Button asChild variant="outline"><Link href="/admin/password">Change password</Link></Button>
          <Button asChild><Link href="/admin/entries/new"><Plus aria-hidden />New entry</Link></Button>
          <form action={logout}><Button type="submit" variant="ghost">Sign out</Button></form>
        </div>
      </header>
      {filter.deleted && <p className="form-success" role="status">Entry deleted.</p>}
      <form key={`${filter.kind ?? ""}|${filter.status ?? ""}`} className="filters" method="get" action="/admin">
        <FilterSelect name="kind" label="Content type" menuLabel="Type" options={kindOptions} defaultValue={filter.kind ?? ""} />
        <FilterSelect name="status" label="Publication status" menuLabel="Status" options={statusOptions} defaultValue={filter.status ?? ""} />
        <Button type="submit" variant="outline">Filter</Button>
        {(filter.kind || filter.status) && <Link className="text-link" href="/admin">Clear filters</Link>}
      </form>
      {!filtered.length ? <p className="empty-state">No matching entries.</p> : (
        <div className="admin-table-wrap" tabIndex={0} role="region" aria-label="Content entries">
          <table className="admin-table">
            <thead><tr><th scope="col">Title</th><th scope="col">Type</th><th scope="col">Status</th><th scope="col">Order</th><th scope="col">Public page</th></tr></thead>
            <tbody>{filtered.map((entry) => <tr key={entry.id}>
              <th scope="row"><Link href={`/admin/entries/${entry.id}`}>{entry.title}</Link>{entry.featured && <small>Featured</small>}</th>
              <td>{categories[entry.kind].label}</td><td><span className={`status-pill status-${entry.status}`}>{entry.status}</span></td><td>{entry.sortOrder}</td>
              <td>{entry.status === "published" && <Link href={entryPath(entry)} aria-label={`Open ${entry.title} on the public site`}><ExternalLink size={16} aria-hidden /></Link>}</td>
            </tr>)}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
