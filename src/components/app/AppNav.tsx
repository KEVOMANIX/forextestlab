"use client";

import Image from "next/image";
import Link from "next/link";
import { BarChart3, BookOpenText, Braces, ChevronLeft, ChevronRight, CircleHelp, CircleUserRound, CreditCard, Crown, LayoutDashboard, LifeBuoy, Loader2, LogIn, LogOut, Menu, Moon, Plus, X, ShieldCheck, Sparkles, Sun, Trophy, WalletCards } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { Logo } from "@/components/Logo";
import logoMark from "../../../public/logo-mark.png";
import logoMarkLight from "../../../public/logo-mark-light.png";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import type { FreePlanSummary } from "@/lib/billing/entitlements";
import { FREE_SESSION_STARTED_EVENT, formatQuotaReset } from "@/lib/billing/plan-limits";
import { isFullScreenPath } from "@/lib/ui/full-screen";
import { NAV_COLLAPSED_COOKIE, NAV_COLLAPSED_MAX_AGE } from "@/lib/ui/nav";
import { ProLock } from "./ProLock";
import { useAppTheme } from "./ThemeContext";

type NavItem = { label: string; href: string; icon: typeof LayoutDashboard; pro?: boolean; newTab?: boolean };

const DASHBOARD: NavItem = { label: "Dashboard", href: "/app", icon: LayoutDashboard };
const REPLAY: NavItem[] = [
  { label: "New backtest", href: "/app/backtest", icon: Plus },
  { label: "Sessions", href: "/app/history", icon: BookOpenText },
  { label: "Analytics", href: "/app/analytics", icon: BarChart3 },
];
const TOOLS: NavItem[] = [
  { label: "Strategy Lab", href: "/app/strategies", icon: Braces },
  { label: "AI Analyst", href: "/app/ai", icon: Sparkles },
  { label: "Challenges", href: "/app/challenges", icon: Trophy },
];
/** Free accounts see these marked PRO in the menu. */
const PRO_HREFS = new Set(["/app/ai", "/app/challenges"]);

const ACCOUNT: NavItem[] = [
  { label: "Account", href: "/account", icon: CircleUserRound },
  { label: "Billing", href: "/account/billing", icon: CreditCard },
  { label: "Plans & Pricing", href: "/pricing", icon: WalletCards, newTab: true },
];
// Help and admin pages open beside the workspace rather than replacing a replay.
const ADMIN: NavItem = { label: "Admin console", href: "/admin", icon: ShieldCheck, newTab: true };
const HELP: NavItem[] = [
  { label: "FAQ", href: "/faq", icon: CircleHelp, newTab: true },
  { label: "Support", href: "/support", icon: LifeBuoy, newTab: true },
];
const NEW_TAB = { target: "_blank", rel: "noopener" } as const;

function initials(displayName: string | null): string {
  if (!displayName) return "FT";
  return displayName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "FT";
}

function isActive(pathname: string, href: string): boolean {
  const target = href.split("#")[0]!;
  return target === "/app" || target === "/account" ? pathname === target : pathname.startsWith(target);
}

function DesktopLink({ item, pathname, compact = false }: { item: NavItem; pathname: string; compact?: boolean }) {
  const Icon = item.icon;
  const active = isActive(pathname, item.href);
  const tab = item.newTab ? NEW_TAB : {};
  if (compact) return <Link href={item.href} {...tab} aria-current={active ? "page" : undefined} aria-label={item.pro ? `${item.label} (Pro)` : item.label} title={item.label} className={`app-nav-link relative mx-auto grid h-9 w-9 place-items-center rounded-md transition-colors ${active ? "bg-[var(--app-hover)] text-[var(--app-text)]" : "app-muted hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]"}`}><Icon size={16} aria-hidden />{item.pro && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-brand-400" aria-hidden />}</Link>;
  return <Link href={item.href} {...tab} aria-current={active ? "page" : undefined} className={`app-nav-link flex min-h-9 items-center gap-2.5 rounded-md px-2 py-1.5 font-medium transition-colors ${active ? "bg-[var(--app-hover)] font-semibold text-[var(--app-text)]" : "app-muted hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]"}`}><Icon size={16} className="shrink-0" aria-hidden /><span className="min-w-0 flex-1 truncate">{item.label}</span>{item.pro && <span className="rounded border border-brand-400/35 px-1.5 py-px text-[9px] font-bold uppercase tracking-wider text-brand-300">PRO</span>}</Link>;
}

function NavGroup({ label, items, pathname, compact = false, markPro }: { label: string; items: NavItem[]; pathname: string; compact?: boolean; markPro?: (item: NavItem) => NavItem }) {
  return <div className={compact ? "mt-3 space-y-1 border-t app-border pt-3" : "mt-5"}>
    {!compact && <p className="app-nav-heading mb-1.5 px-2 font-semibold app-muted">{label}</p>}
    <div className="space-y-0.5">{items.map((item) => <DesktopLink key={item.href} item={markPro?.(item) ?? item} pathname={pathname} compact={compact} />)}</div>
  </div>;
}

/** `freePlan`: set for a Free account, so Pro-only destinations carry the Pro mark and the plan card shows. */
export function AppNav({ signedIn, displayName, admin = false, freePlan = null, initialCollapsed = false }: { signedIn: boolean; displayName: string | null; admin?: boolean; freePlan?: FreePlanSummary | null; initialCollapsed?: boolean }) {
  const free = Boolean(freePlan);
  const { theme, toggle } = useAppTheme();
  const router = useRouter();
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);
  const menuItem = (item: NavItem): NavItem => {
    if (free && PRO_HREFS.has(item.href)) return { ...item, pro: true };
    return item;
  };
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  // The phone menu closes on navigation and Escape, and stops the page scrolling behind it.
  useEffect(() => setMobileOpen(false), [pathname]);
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setMobileOpen(false); };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = overflow; window.removeEventListener("keydown", onKey); };
  }, [mobileOpen]);
  const search = useSearchParams();
  const fullScreen = isFullScreenPath(pathname, search);
  // Full-screen pages start with the menu as icons whatever the saved choice;
  // opening it there lasts until the trader leaves the page.
  const [openOnFullScreen, setOpenOnFullScreen] = useState(false);
  useEffect(() => setOpenOnFullScreen(false), [fullScreen]);
  const compact = fullScreen ? !openOnFullScreen : collapsed;

  function toggleCollapsed() {
    if (fullScreen) {
      setOpenOnFullScreen((open) => !open);
      return;
    }
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${NAV_COLLAPSED_COOKIE}=${next ? "1" : "0"}; path=/; max-age=${NAV_COLLAPSED_MAX_AGE}; samesite=lax`;
  }

  async function signOut() {
    const supabase = createBrowserSupabaseClient();
    if (!supabase || signingOut) return;
    setSigningOut(true);
    await supabase.auth.signOut();
    router.replace("/");
    router.refresh();
  }

  return <>
    <aside className={`app-nav-sidebar hidden min-h-dvh flex-col border-r app-border bg-[var(--app-sidebar)] lg:sticky lg:top-0 lg:z-30 lg:row-span-2 lg:h-dvh lg:self-start lg:flex ${compact ? "lg:w-14" : "lg:w-60"}`}>
      <button type="button" onClick={toggleCollapsed} aria-label={compact ? "Expand menu" : "Collapse menu"} title={compact ? "Expand menu" : "Collapse menu"} aria-expanded={!compact} className="absolute -right-3 top-1/2 z-10 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full border app-border bg-[var(--app-panel-solid)] app-muted shadow-md transition-colors hover:border-brand-400/60 hover:text-brand-300">{compact ? <ChevronRight size={14} strokeWidth={2.4} aria-hidden /> : <ChevronLeft size={14} strokeWidth={2.4} aria-hidden />}</button>
      {compact
        ? <div className="flex h-16 items-center justify-center"><Link href="/" aria-label="ForexTestLab home"><Image src={theme === "light" ? logoMarkLight : logoMark} alt="" className="h-7 w-7 object-contain" /></Link></div>
        : <div className="flex h-16 items-center px-4"><Logo className="h-8" /></div>}
      <nav aria-label="Workspace navigation" className={`flex-1 overflow-y-auto ${compact ? "px-2 py-2" : "px-2 py-3"}`}>
        {compact ? <>
          <DesktopLink item={DASHBOARD} pathname={pathname} compact />
          <NavGroup label="Replay" items={REPLAY} pathname={pathname} compact />
          <NavGroup label="Tools" items={TOOLS} pathname={pathname} compact markPro={menuItem} />
          <NavGroup label="Account" items={ACCOUNT} pathname={pathname} compact />
          <NavGroup label="Chat with us" items={HELP} pathname={pathname} compact />
          {admin && <NavGroup label="Administration" items={[ADMIN]} pathname={pathname} compact />}
        </> : <>
          <DesktopLink item={DASHBOARD} pathname={pathname} />
          <NavGroup label="Replay" items={REPLAY} pathname={pathname} />
          <NavGroup label="Tools" items={TOOLS} pathname={pathname} markPro={menuItem} />
          <NavGroup label="Account" items={ACCOUNT} pathname={pathname} />
          <NavGroup label="Chat with us" items={HELP} pathname={pathname} />
          {admin && <NavGroup label="Administration" items={[ADMIN]} pathname={pathname} />}
          </>}
      </nav>
      {compact ? (
        <div className="flex flex-col items-center gap-2 border-t app-border py-3">
          <Link href={signedIn ? "/account" : "/sign-in"} title={signedIn ? `${displayName ?? "Account settings"}${free ? "" : " · Pro"}` : "Sign in"} aria-label={signedIn ? `Account settings${free ? "" : ", Pro plan"}` : "Sign in"} className={`relative mt-1.5 grid h-9 w-9 place-items-center rounded-full text-[11px] font-bold transition-transform hover:scale-105 ${signedIn ? "bg-gradient-to-br from-brand-200 to-brand-600 text-surface-950" : "bg-[var(--app-accent-wash)] text-brand-300 ring-1 ring-brand-400/25"} ${signedIn && !free ? "shadow-[0_0_0_2px_var(--app-sidebar),0_0_0_4px_#f2c14e]" : ""}`}>
            {signedIn ? initials(displayName) : <LogIn size={15} aria-hidden />}
            {signedIn && !free && <span data-testid="sidebar-pro-plan" className="absolute -right-2 -top-2.5 grid h-4 w-4 place-items-center rounded-full bg-[#f2c14e] text-[#2a1e00] shadow-[0_0_0_2px_var(--app-sidebar)]" aria-hidden><Crown size={10} fill="currentColor" strokeWidth={1.5} /></span>}
          </Link>
          {signedIn && <button type="button" onClick={signOut} disabled={signingOut} aria-label="Sign out" title="Sign out" className="grid h-9 w-9 place-items-center rounded-lg app-muted transition-colors hover:bg-loss/[0.08] hover:text-loss disabled:cursor-wait disabled:opacity-50">{signingOut ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <LogOut size={15} aria-hidden />}</button>}
        </div>
      ) : (
      <div className="border-t app-border">
        {freePlan && <FreePlanLine plan={freePlan} />}
        <div className={`flex items-center gap-1 px-2 pb-3 ${freePlan ? "pt-1" : "pt-3"}`}>
          <Link href={signedIn ? "/account" : "/sign-in"} className="group flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-[var(--app-hover)]">
            <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--app-accent-wash)] text-[11px] font-bold text-brand-300 ring-1 ring-brand-400/25">
              {signedIn ? initials(displayName) : <LogIn size={15} aria-hidden />}
              {signedIn && <span className="absolute -bottom-px -right-px h-2.5 w-2.5 rounded-full border-2 border-[var(--app-sidebar)] bg-profit" aria-label="Signed in" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2"><span className="truncate text-xs font-semibold text-[var(--app-text)]">{signedIn ? displayName ?? "ForexTestLab trader" : "Sign in"}</span>{signedIn && !free && <ProBadge />}</span>
              <span className="block truncate text-[10px] app-muted">{signedIn ? "Account settings" : "Access your workspace"}</span>
            </span>
          </Link>
          {signedIn && <button type="button" onClick={signOut} disabled={signingOut} aria-label="Sign out" title="Sign out" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg app-muted transition-colors hover:bg-loss/[0.08] hover:text-loss disabled:cursor-wait disabled:opacity-50">{signingOut ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <LogOut size={15} aria-hidden />}</button>}
        </div>
      </div>
      )}
    </aside>

    {!fullScreen && <header className="sticky top-0 z-40 hidden h-16 items-center justify-between border-b app-border bg-[var(--app-bg)]/90 px-7 backdrop-blur lg:flex"><div className="flex min-w-0 items-center gap-3 text-sm"><span className="app-muted">Workspace</span><span className="app-muted">/</span><span className="truncate font-semibold">{pathname.startsWith("/account") ? "Account" : pathname.startsWith("/app/backtest") ? "Backtester" : pathname.startsWith("/app/analytics") ? "Analytics" : pathname.startsWith("/app/history") ? "Sessions" : pathname.startsWith("/app/strategies") ? "Strategy Lab" : pathname.startsWith("/app/challenges") ? "Challenges" : pathname.startsWith("/app/ai") ? "AI Analyst" : pathname.startsWith("/app/support") ? "Support" : "Dashboard"}</span></div><button type="button" onClick={toggle} className="grid h-9 w-9 place-items-center rounded-lg border app-border app-muted transition-colors hover:text-brand-300" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}>{theme === "dark" ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}</button></header>}
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b app-border bg-[var(--app-bg)]/90 px-4 backdrop-blur lg:hidden"><Link href="/app"><Logo className="h-7" /></Link><div className="flex items-center gap-2"><button type="button" onClick={toggle} className="grid h-9 w-9 place-items-center rounded-lg border app-border" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}>{theme === "dark" ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}</button><button type="button" onClick={() => setMobileOpen(true)} aria-label="Open menu" aria-expanded={mobileOpen} aria-controls="mobile-app-menu" className="grid h-9 w-9 place-items-center rounded-lg app-muted transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]"><Menu size={18} aria-hidden /></button></div></header>
    {mobileOpen && <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
      <button type="button" aria-label="Close menu" tabIndex={-1} onClick={() => setMobileOpen(false)} className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" />
      <div id="mobile-app-menu" className="app-nav-sidebar absolute inset-y-0 left-0 flex w-[min(18rem,86vw)] flex-col border-r app-border bg-[var(--app-sidebar)] shadow-2xl">
        <div className="flex h-14 shrink-0 items-center justify-between border-b app-border px-4"><Link href="/app" onClick={() => setMobileOpen(false)}><Logo className="h-7" /></Link><button type="button" autoFocus onClick={() => setMobileOpen(false)} aria-label="Close menu" className="grid h-9 w-9 place-items-center rounded-lg app-muted transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]"><X size={18} aria-hidden /></button></div>
        <nav aria-label="Workspace navigation" className="flex-1 overflow-y-auto overscroll-contain px-2 py-3" onClick={(event) => { if ((event.target as HTMLElement).closest("a")) setMobileOpen(false); }}>
          <DesktopLink item={DASHBOARD} pathname={pathname} />
          <NavGroup label="Replay" items={REPLAY} pathname={pathname} />
          <NavGroup label="Tools" items={TOOLS} pathname={pathname} markPro={menuItem} />
          <NavGroup label="Account" items={ACCOUNT} pathname={pathname} />
          <NavGroup label="Chat with us" items={HELP} pathname={pathname} />
          {admin && <NavGroup label="Administration" items={[ADMIN]} pathname={pathname} />}
        </nav>
        <div className="shrink-0 border-t app-border pb-[env(safe-area-inset-bottom)]">
          {freePlan && <FreePlanLine plan={freePlan} />}
          <div className={`flex items-center gap-1 px-2 pb-3 ${freePlan ? "pt-1" : "pt-3"}`}>
            <Link href={signedIn ? "/account" : "/sign-in"} onClick={() => setMobileOpen(false)} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-[var(--app-hover)]">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--app-accent-wash)] text-[11px] font-bold text-brand-300 ring-1 ring-brand-400/25">{signedIn ? initials(displayName) : <LogIn size={15} aria-hidden />}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2"><span className="truncate text-xs font-semibold text-[var(--app-text)]">{signedIn ? displayName ?? "ForexTestLab trader" : "Sign in"}</span>{signedIn && !free && <ProBadge />}</span>
                <span className="block truncate text-[10px] app-muted">{signedIn ? "Account settings" : "Access your workspace"}</span>
              </span>
            </Link>
            {signedIn && <button type="button" onClick={signOut} disabled={signingOut} aria-label="Sign out" title="Sign out" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg app-muted transition-colors hover:bg-loss/[0.08] hover:text-loss disabled:cursor-wait disabled:opacity-50">{signingOut ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <LogOut size={15} aria-hidden />}</button>}
          </div>
        </div>
      </div>
    </div>}
  </>;
}

function ProBadge() {
  return <span data-testid="sidebar-pro-plan" className="inline-flex shrink-0 items-center rounded border border-brand-400/20 bg-[var(--app-accent-wash)] px-1.5 py-0.5 text-[9px] font-semibold leading-none tracking-wide text-brand-300">PRO</span>;
}

/** Free accounts: this month's sessions and one way into Pro, above the profile. */
function FreePlanLine({ plan }: { plan: FreePlanSummary }) {
  // Sessions started since the layout loaded; the layout survives client navigation.
  const [started, setStarted] = useState(0);
  useEffect(() => {
    const count = () => setStarted((value) => value + 1);
    window.addEventListener(FREE_SESSION_STARTED_EVENT, count);
    return () => window.removeEventListener(FREE_SESSION_STARTED_EVENT, count);
  }, []);
  const used = Math.min(plan.limit, plan.used + started);
  const left = plan.limit - used;
  return <div className="px-4 pb-1.5 pt-3">
    <div className="flex items-baseline justify-between gap-2 text-[11px] app-muted">
      <span className="truncate" title={`Renews ${formatQuotaReset(plan.resetsAt)}`}><span className="font-semibold text-[var(--app-text)]">Free</span> · {left} of {plan.limit} left</span>
      <ProLock feature="sessions" className="shrink-0 rounded text-[11px] font-semibold text-brand-300 transition-colors hover:text-brand-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-400">Upgrade →</ProLock>
    </div>
    <div className="mt-1.5 flex gap-[3px]" role="meter" aria-label="Free sessions used this month" aria-valuemin={0} aria-valuemax={plan.limit} aria-valuenow={used}>
      {Array.from({ length: plan.limit }, (_, index) => <span key={index} className={`h-1 flex-1 rounded-full ${index < used ? "bg-brand-400" : "bg-[var(--app-border)]"}`} />)}
    </div>
  </div>;
}
