import { workRepository } from "@/repositories/work";
import { Plus } from "lucide-react";
import Link from "next/link";
import { AdminContentNav } from "@/components/admin-content-nav";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/admin";

export default async function WorkDashboard({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  await requireAdmin();
  const [{ deleted }, roles] = await Promise.all([
    searchParams,
    workRepository.listAdmin(),
  ]);

  return (
    <>
      <AdminContentNav current="work" />
      <header className="admin-heading">
        <div><h1>Work</h1><p className="muted">Manage the roles shown on your Work page.</p></div>
        <Button asChild><Link href="/admin/work/new"><Plus aria-hidden />New role</Link></Button>
      </header>
      {deleted && <p className="form-success" role="status">Role deleted.</p>}
      {roles.length ? <div className="admin-table-wrap" tabIndex={0} role="region" aria-label="Work roles">
        <table className="admin-table">
          <thead><tr><th scope="col">Company</th><th scope="col">Role</th><th scope="col">Dates</th><th scope="col">Status</th></tr></thead>
          <tbody>{roles.map((role) => <tr key={role.id}>
            <th scope="row"><Link href={`/admin/work/${role.id}`}>{role.employer}</Link></th>
            <td>{role.role}</td><td>{role.period}</td><td><span className={`status-pill status-${role.status}`}>{role.status}</span></td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="empty-state">No roles yet.</p>}
    </>
  );
}
