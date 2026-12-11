import { ArrowUpRight, Mail, MapPin, Rss } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ContentLink, Profile } from "@/lib/content-model";
import { navLinks, siteUrl } from "@/lib/site";
import { BackToTop } from "./back-to-top";
import { Brand } from "./brand";
import { ContentAnchor, newTabHintId } from "./content-anchor";
import { ThemeSelect } from "./theme";
import { SiteNav, MobileNav } from "./site-nav";
import { CommandMenu } from "./command-menu";

export { Brand };

export function SiteHeader({ name }: { name: string }) {
  return (
    <header className="site-header site-header-sticky">
      <div className="site-width header-inner">
        <Brand name={name} />
        <SiteNav />
        <div className="header-actions"><CommandMenu /><ThemeSelect /><MobileNav name={name} /></div>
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

function resolveSocialIcon(label: string, url: string) {
  if (label === "Email" && /^mailto:[^?@]+@gmail\.com(?:\?|$)/i.test(url)) return gmailIcon;
  return linkIcons.get(label);
}

export function SocialLinks({ links, labelled = true, iconOnly = false }: { links: ContentLink[]; labelled?: boolean; iconOnly?: boolean }) {
  const origin = siteUrl().origin;
  return (
    <ul className={iconOnly ? "footer-social-icons" : "social-links"} aria-label={labelled ? "Profiles and contact" : undefined}>
      {links.map(({ label, url }, i) => {
        const icon = resolveSocialIcon(label, url) ?? <ArrowUpRight size={16} aria-hidden />;

        return (
          <li key={`${label}-${url}-${i}`}>
            <ContentAnchor
              href={url}
              siteOrigin={origin}
              aria-label={iconOnly ? label : undefined}
              data-label={iconOnly ? label : undefined}
            >
              {icon}{!iconOnly && label}
            </ContentAnchor>
          </li>
        );
      })}
    </ul>
  );
}

export function SiteFooter({ profile }: { profile: Profile }) {
  const origin = siteUrl().origin;
  const emailLink = profile.links.find((item) => item.url.startsWith("mailto:") || item.label === "Email");

  return (
    <footer className="site-footer">
      <div className="site-width">
        <div className="site-footer-grid">
          <div className="site-footer-brand">
            <div className="site-footer-brand-row">
              <Brand name={profile.name} />
              {profile.role && <span className="site-footer-role">{profile.role}</span>}
            </div>
            {profile.intro && <p className="site-footer-intro">{profile.intro}</p>}
            {profile.links.length > 0 && (
              <nav aria-label="Profiles and contact">
                <SocialLinks links={profile.links} labelled={false} iconOnly />
              </nav>
            )}
          </div>

          <nav className="site-footer-col" aria-labelledby="footer-explore-heading">
            <h2 id="footer-explore-heading" className="site-footer-kicker">Explore</h2>
            <ul className="site-footer-nav-grid">
              {navLinks.map(({ href, label }) => (
                <li key={href}><Link href={href}>{label}</Link></li>
              ))}
            </ul>
          </nav>

          <div className="site-footer-col">
            <h2 className="site-footer-kicker">More</h2>
            <ul className="site-footer-link-list">
              <li>
                <a href="/Aman-Meenia-Resume.pdf" target="_blank" rel="noopener noreferrer" aria-describedby={newTabHintId}>
                  Resume PDF<ArrowUpRight size={13} aria-hidden />
                </a>
              </li>
              {emailLink && (
                <li>
                  <ContentAnchor href={emailLink.url} siteOrigin={origin}>Get in touch</ContentAnchor>
                </li>
              )}
              <li><Link href="/admin">Admin</Link></li>
            </ul>
          </div>
        </div>

        <div className="site-footer-bottom">
          <div className="site-footer-meta">
            <span>© {new Date().getUTCFullYear()} {profile.name}</span>
            {profile.location && (
              <span className="site-footer-location">
                <MapPin size={13} aria-hidden />{profile.location}
              </span>
            )}
          </div>
          <BackToTop />
        </div>
      </div>
    </footer>
  );
}
