import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { getProfile } from "@/lib/content";
import "./experience.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const profile = await getProfile();
  const title = `${profile.name} — ${profile.role}`;
  return {
    title: { default: title, template: `%s · ${profile.name}` },
    description: profile.intro,
    openGraph: { title, description: profile.intro, type: "website", siteName: profile.name },
  };
}

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const profile = await getProfile();
  return (
    <>
      <SiteHeader name={profile.name} />
      <main id="main" tabIndex={-1} className="site-width site-main">{children}</main>
      <SiteFooter profile={profile} />
    </>
  );
}
