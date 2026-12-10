import { ArrowUpRight, Mail, Rss, Terminal } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ContentLink, Profile } from "@/lib/content-model";
import { siteUrl } from "@/lib/site";
import { ContentAnchor } from "./content-anchor";
import { ThemeSelect } from "./theme";
import { SiteNav } from "./site-nav";
import { CommandMenu } from "./command-menu";

export function Brand({ name }: { name: string }) {
  return (
    <Link href="/" className="brand">
      <span className="brand-mark"><Terminal size={17} strokeWidth={2.3} aria-hidden /></span>
      <span>{name}</span>
    </Link>
  );
}

export function SiteHeader({ name }: { name: string }) {
  return (
    <header className="site-header site-header-sticky">
      <div className="site-width header-inner">
        <Brand name={name} />
        <SiteNav />
        <div className="header-actions"><CommandMenu /><ThemeSelect /></div>
      </div>
    </header>
  );
}

function SocialIcon({ file, darkFile, className = "" }: { file: string; darkFile?: string; className?: string }) {
  return (
    <span className={`social-link-icon ${className}`} aria-hidden>
      <Image src={`/social-icons/${file}`} alt="" width={18} height={18} unoptimized className={darkFile ? "dark:hidden" : undefined} />
      {darkFile && <Image src={`/social-icons/${darkFile}`} alt="" width={18} height={18} unoptimized className="hidden dark:block" />}
    </span>
  );
}

const gmailIcon = <SocialIcon file="gmail.svg" />;
const linkIcons = new Map(Object.entries({
  GitHub: <SocialIcon file="github-black.svg" darkFile="github-white.svg" />,
  LinkedIn: <SocialIcon file="linkedin-blue.png" darkFile="linkedin-white.png" />,
  Email: <Mail size={16} aria-hidden />,
  YouTube: <SocialIcon file="youtube-red.png" />,
  LeetCode: <SocialIcon file="leetcode.png" className="dark:rounded-sm dark:bg-white dark:p-px" />,
  X: <SocialIcon file="x-black.png" darkFile="x-white.png" />,
  RSS: <Rss size={16} aria-hidden />,
}));

export function SocialLinks({ links }: { links: ContentLink[] }) {
  const origin = siteUrl().origin;
  return (
    <ul className="social-links" aria-label="Profiles and contact">
      {links.map(({ label, url }, i) => {
        const icon = label === "Email" && /^mailto:[^?@]+@gmail\.com(?:\?|$)/i.test(url)
          ? gmailIcon
          : linkIcons.get(label);

        return (
          <li key={`${label}-${url}-${i}`}>
            <ContentAnchor href={url} siteOrigin={origin}>
              {icon ?? <ArrowUpRight size={16} aria-hidden />}{label}
            </ContentAnchor>
          </li>
        );
      })}
    </ul>
  );
}

export function SiteFooter({ profile }: { profile: Profile }) {
  return (
    <footer className="site-width site-footer">
      <span>© {new Date().getUTCFullYear()} {profile.name}</span>
      <nav aria-label="Footer">
        <Link href="/open-source">Open source</Link>
        <a href="/feed.xml"><Rss size={14} aria-hidden /> RSS</a>
        <Link href="/admin">Admin</Link>
      </nav>
    </footer>
  );
}
