import { ArrowRight, Info } from "lucide-react";
import Link from "next/link";

import { AppVersion } from "@/components/AppVersion";
import { Logo } from "@/components/Logo";
import { siteConfig } from "@/lib/site";

const workspaceLinks = [
  { label: "Dashboard", href: "/app" },
  { label: "Saved sessions", href: "/app/history" },
  { label: "Account", href: "/account" },
] as const;

const supportLinks = [
  { label: "Help & support", href: "/support" },
  { label: "Contact us", href: "/contact" },
  { label: "Plans & pricing", href: "/pricing" },
] as const;

const legalLinks = [
  { label: "Risk disclosure", href: "/risk-disclosure" },
  { label: "Terms", href: "/terms" },
  { label: "Privacy", href: "/privacy" },
] as const;

function FooterLinks({
  title,
  links,
}: {
  title: string;
  links: readonly { label: string; href: string }[];
}) {
  return (
    <nav aria-label={title}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] app-muted">
        {title}
      </p>
      <ul className="mt-3 grid gap-2.5 text-xs sm:grid-cols-2 lg:grid-cols-1">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="group inline-flex items-center gap-1.5 font-medium text-[var(--app-text)] transition-colors hover:text-brand-300"
            >
              {link.label}
              <ArrowRight
                size={11}
                className="opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100"
                aria-hidden
              />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function AppFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="dashboard-workspace relative mt-auto overflow-hidden border-t app-border bg-[var(--app-bg)] px-0 pt-7 pb-0 sm:pt-8">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-400/55 to-transparent"
        aria-hidden
      />

      <div className="w-full">
        <div className="relative overflow-hidden rounded-none border-y app-border bg-[var(--app-panel)] shadow-[0_24px_70px_-48px_rgba(0,0,0,0.9)]">
          <div
            className="pointer-events-none absolute -right-20 -top-28 h-72 w-72 rounded-full bg-brand-400/[0.08] blur-3xl"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute bottom-0 left-0 h-px w-1/2 bg-gradient-to-r from-brand-400/45 to-transparent"
            aria-hidden
          />

          <div className="relative grid gap-8 px-5 py-6 sm:px-7 lg:grid-cols-[minmax(320px,1.4fr)_minmax(160px,.55fr)_minmax(160px,.55fr)] lg:items-center lg:gap-10 lg:px-8">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <Logo className="h-8" />
                <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-400/20 bg-brand-400/[0.07] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.13em] text-brand-300">
                  Strategy workspace
                </span>
              </div>
              <p className="mt-4 max-w-md text-xs leading-5 app-muted">
                Replay markets, review every decision, and build a process you can
                trust before real capital is involved.
              </p>
            </div>

            <FooterLinks title="Workspace" links={workspaceLinks} />
            <FooterLinks title="Support" links={supportLinks} />

          </div>

          <div className="relative flex flex-col gap-4 border-t app-border px-5 py-4 sm:px-7 lg:flex-row lg:items-center lg:justify-between lg:px-8">
            <div className="flex items-start gap-2.5 text-[10px] leading-4 app-muted">
              <Info
                size={14}
                className="mt-px shrink-0 text-brand-300"
                aria-hidden
              />
              <p>
                Educational market simulation only. Historical results do not
                guarantee future performance.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between lg:justify-end">
              <nav className="flex flex-wrap items-center gap-x-4 gap-y-2" aria-label="Legal">
                {legalLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="text-[10px] font-medium app-muted transition-colors hover:text-brand-300"
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>
              <span className="hidden h-3 w-px bg-[var(--app-border)] sm:block" aria-hidden />
              <p className="whitespace-nowrap text-[10px] app-muted">
                © {year} {siteConfig.company}. All rights reserved.
              </p>
              <span className="hidden h-3 w-px bg-[var(--app-border)] sm:block" aria-hidden />
              <AppVersion className="whitespace-nowrap text-[10px] app-muted" />
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
