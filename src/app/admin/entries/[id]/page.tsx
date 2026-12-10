import { entryRepository } from "@/repositories/entries";
import { ArrowLeft, ExternalLink } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { uuidSchema } from "@/validation/common";
import { DeleteEntry, EntryEditor } from "@/components/admin-editor";
import { requireAdmin } from "@/lib/admin";
import { mediaRepository } from "@/repositories/media";
import { supportsMedia } from "@/lib/article-media";
import { entryPath } from "@/lib/content-model";
import { siteUrl } from "@/lib/site";

export default async function EntryPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; kind?: string }>;
}) {
  await requireAdmin();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const isNew = id === "new";
  if (!isNew && !uuidSchema.safeParse(id).success) notFound();
  const entry = isNew ? undefined : await entryRepository.findEditable(id);
  if (!isNew && !entry) notFound();
  const blog = entry?.kind === "article" || (isNew && query.kind === "article");
  const media = entry && supportsMedia(entry.kind) ? await mediaRepository.list(entry.id) : [];

  return (
    <>
      <Link href={blog ? "/admin/blog" : "/admin"} className="back-link"><ArrowLeft size={16} aria-hidden />{blog ? "Blog" : "Content"}</Link>
      <header className="admin-heading">
        <h1>{blog ? entry ? "Edit article" : "New article" : entry ? "Edit entry" : "New entry"}</h1>
        {entry?.status === "published" && <Link href={entryPath(entry)} className="text-link">View public page <ExternalLink size={16} aria-hidden /></Link>}
      </header>
      {query.saved && <p className="form-success" role="status">Entry saved.</p>}
      <EntryEditor key={entry ? `${entry.id}-${entry.version}` : "new"} siteOrigin={siteUrl().origin} entry={entry} initialMedia={media} startArticle={blog} />
      {entry && <DeleteEntry id={entry.id} version={entry.version} />}
    </>
  );
}
