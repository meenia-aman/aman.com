import { workRepository } from "@/repositories/work";
import { ArrowLeft, ExternalLink } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { uuidSchema } from "@/validation/common";
import { DeleteWork, WorkEditor } from "@/components/work-editor";
import { requireAdmin } from "@/lib/admin";

export default async function WorkEditPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  await requireAdmin();
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  if (id !== "new" && !uuidSchema.safeParse(id).success) notFound();
  const work = id === "new" ? undefined : await workRepository.find(id);
  if (id !== "new" && !work) notFound();
  return (
    <>
      <Link href="/admin/work" className="back-link"><ArrowLeft size={16} aria-hidden />Work</Link>
      <header className="admin-heading">
        <h1>{work ? "Edit role" : "New role"}</h1>
        {work?.status === "published" && <Link href={`/work/${work.slug}`} className="text-link">View public page <ExternalLink size={16} aria-hidden /></Link>}
      </header>
      {saved && <p className="form-success" role="status">Role saved.</p>}
      <WorkEditor key={work ? `${work.id}-${work.version}` : "new"} work={work} />
      {work && <DeleteWork work={work} />}
    </>
  );
}
