"use client";

import { ArrowRight, Check, Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useColorTheme } from "@/hooks/use-color-theme";
import { navLinks } from "@/lib/site";
import { Brand } from "./brand";
import { themeOptions } from "./theme";

function isActiveRoute(pathname: string, href: string) {
  return href === "/" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="main-nav">
      {navLinks.map(({ href, label }) => {
        const selected = isActiveRoute(pathname, href);
        return <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} data-active={selected || undefined}>{label}</Link>;
      })}
    </nav>
  );
}

export function MobileNav({ name }: { name: string }) {
  const pathname = usePathname();
  const { value: theme, setTheme } = useColorTheme();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const open = openPath === pathname;
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<number | null>(null);

  function clearTimer() {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }

  function finishClose(restoreFocus = false) {
    clearTimer();
    setClosing(false);
    setOpenPath(null);
    document.documentElement.classList.remove("mobile-nav-open");
    if (dialog.current?.open) dialog.current.close();
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }

  function openMenu() {
    clearTimer();
    setClosing(false);
    setOpenPath(pathname);
    document.documentElement.classList.add("mobile-nav-open");
    if (!dialog.current?.open) dialog.current?.showModal();
  }

  function requestClose(restoreFocus = true) {
    if (!open || closing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finishClose(restoreFocus);
      return;
    }
    setClosing(true);
    closeTimer.current = window.setTimeout(() => finishClose(restoreFocus), 180);
  }

  useEffect(() => {
    if (!open && dialog.current?.open) {
      dialog.current.close();
      document.documentElement.classList.remove("mobile-nav-open");
    }
  }, [open]);

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 761px)");
    function onMediaChange(event: MediaQueryListEvent) {
      if (event.matches && dialog.current?.open) {
        clearTimer();
        setClosing(false);
        setOpenPath(null);
        document.documentElement.classList.remove("mobile-nav-open");
        dialog.current.close();
      }
    }
    desktopQuery.addEventListener("change", onMediaChange);
    return () => {
      desktopQuery.removeEventListener("change", onMediaChange);
      clearTimer();
      document.documentElement.classList.remove("mobile-nav-open");
    };
  }, []);

  return (
    <div className="mobile-nav">
      <button
        ref={trigger}
        type="button"
        className="mobile-nav-trigger"
        aria-label="Open navigation menu"
        aria-expanded={open}
        aria-controls="mobile-nav-dialog"
        onClick={openMenu}
      >
        <Menu size={17} aria-hidden />
      </button>

      <dialog
        ref={dialog}
        id="mobile-nav-dialog"
        className="mobile-nav-dialog"
        aria-labelledby="mobile-nav-title"
        data-closing={closing || undefined}
        onCancel={(event) => {
          event.preventDefault();
          requestClose(true);
        }}
        onClose={() => {
          clearTimer();
          setClosing(false);
          setOpenPath(null);
          document.documentElement.classList.remove("mobile-nav-open");
        }}
      >
        <div className="mobile-nav-shell">
          <h2 id="mobile-nav-title" className="sr-only">Site navigation</h2>
          <div className="site-width mobile-nav-header">
            <Brand name={name} onClick={() => finishClose(false)} />
            <button
              type="button"
              className="mobile-nav-trigger mobile-nav-close"
              aria-label="Close navigation menu"
              onClick={() => requestClose(true)}
            >
              <X size={17} aria-hidden />
            </button>
          </div>

          <div className="site-width mobile-nav-body">
            <nav className="mobile-nav-links" aria-label="Mobile navigation">
              <p className="mobile-nav-kicker" aria-hidden>Explore</p>
              {navLinks.map(({ href, label }, index) => {
                const selected = isActiveRoute(pathname, href);
                return (
                  <Link
                    key={href}
                    href={href}
                    className="mobile-nav-link"
                    style={{ "--nav-index": index } as CSSProperties}
                    aria-current={pathname === href ? "page" : undefined}
                    data-active={selected || undefined}
                    onClick={() => finishClose(false)}
                  >
                    <span>{label}</span>
                    {selected ? <Check size={16} className="theme-check" aria-hidden /> : <ArrowRight size={15} className="mobile-nav-arrow" aria-hidden />}
                  </Link>
                );
              })}
            </nav>

            <div className="mobile-nav-appearance" role="group" aria-labelledby="mobile-theme-label">
              <p id="mobile-theme-label" className="mobile-nav-kicker">Appearance</p>
              <div className="mobile-theme-segmented">
                {themeOptions.map(({ value: optionValue, label, icon: Icon }) => {
                  const active = optionValue === theme;
                  return (
                    <button
                      key={optionValue}
                      type="button"
                      className="mobile-theme-option"
                      aria-pressed={active}
                      onClick={() => setTheme(optionValue)}
                    >
                      <Icon size={15} aria-hidden />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </dialog>
    </div>
  );
}
