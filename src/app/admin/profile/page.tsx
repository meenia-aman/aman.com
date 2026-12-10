import { profileRepository } from "@/repositories/profiles";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { ProfileEditor } from "@/components/profile-editor";
import { requireAdmin } from "@/lib/admin";
import { siteUrl } from "@/lib/site";

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await requireAdmin();
  const [{ saved }, profile] = await Promise.all([
    searchParams, profileRepository.find(),
  ]);
  return (
    <>
      <Link href="/admin" className="back-link"><ArrowLeft size={16} aria-hidden />Content</Link>
      <header className="admin-heading"><h1>Edit profile</h1></header>
      {saved && <p className="form-success" role="status">Profile saved.</p>}
      {profile ? <ProfileEditor key={profile.version} siteOrigin={siteUrl().origin} profile={profile.data} version={profile.version} />
        : <p className="empty-state">Run the seed command to initialize the site profile.</p>}
    </>
  );
}
