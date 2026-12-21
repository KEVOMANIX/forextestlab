import { Activity, CheckCircle2, MessageSquareText, MousePointerClick, Users } from "lucide-react";

import { AdminPageHeader, AdminStat, AdminTable, adminTd, adminTh } from "@/components/admin/AdminUI";
import { requireAdmin } from "@/lib/admin";
import { FEEDBACK_AREAS } from "@/lib/feedback/prompt";
import { prisma } from "@/lib/db";
import { formatNewYorkDateTime } from "@/lib/date-time";

interface FunnelRow { name: string; people: bigint; events: bigint }

export default async function AdminAnalyticsPage() {
  await requireAdmin("/admin/analytics");
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [funnel, visitRows, paidRows, topPaths, feedback, average] = await Promise.all([
    prisma.$queryRaw<FunnelRow[]>`
      SELECT "name", COUNT(DISTINCT COALESCE("userId", "anonymousId")) AS people, COUNT(*) AS events
      FROM "ProductEvent" WHERE "createdAt" >= ${since}
      GROUP BY "name" ORDER BY events DESC`,
    // A visit is any page view, the pricing page included.
    prisma.$queryRaw<Array<{ people: bigint }>>`
      SELECT COUNT(DISTINCT COALESCE("userId", "anonymousId")) AS people
      FROM "ProductEvent" WHERE "createdAt" >= ${since} AND "name" IN ('page_view', 'pricing_viewed')`,
    prisma.$queryRaw<Array<{ people: bigint }>>`
      SELECT COUNT(DISTINCT "userId") AS people
      FROM "BillingPayment" WHERE "status" = 'success' AND COALESCE("paidAt", "createdAt") >= ${since}`,
    prisma.productEvent.groupBy({ by: ["path"], where: { name: "page_view", createdAt: { gte: since }, path: { not: null } }, _count: true, orderBy: { _count: { path: "desc" } }, take: 12 }),
    prisma.productFeedback.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.productFeedback.aggregate({ _avg: { rating: true }, _count: true }),
  ]);
  const byName = new Map(funnel.map((row) => [row.name, Number(row.people)]));
  const visitors = Number(visitRows[0]?.people ?? 0);
  const paid = Number(paidRows[0]?.people ?? 0);
  const signups = byName.get("signup_completed") ?? 0;
  const created = byName.get("backtest_created") ?? 0;
  const completed = byName.get("backtest_completed") ?? 0;
  const percent = (value: number, total: number) => total ? `${((value / total) * 100).toFixed(1)}%` : "0%";

  return <>
    <AdminPageHeader eyebrow="Product intelligence" title="Activation & feedback" description="First-party, privacy-conscious conversion signals from the last 30 days. No IP addresses or browser fingerprints are retained." />
    <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      <AdminStat label="Visitors" value={String(visitors)} detail="Unique anonymous or signed-in IDs" icon={Users} />
      <AdminStat label="Signups" value={String(signups)} detail={`${percent(signups, visitors)} of visitors`} icon={MousePointerClick} />
      <AdminStat label="Started a backtest" value={String(created)} detail={`${percent(created, Math.max(signups, visitors))} of visitors`} icon={Activity} />
      <AdminStat label="Completed a backtest" value={String(completed)} detail={`${percent(completed, created)} of starters`} icon={CheckCircle2} />
      <AdminStat label="Feedback" value={average._avg.rating ? `${average._avg.rating.toFixed(1)}/5` : "—"} detail={`${average._count} responses`} icon={MessageSquareText} />
    </section>
    <FunnelSteps steps={[
      { label: "Visited the site", value: visitors },
      { label: "Viewed pricing", value: byName.get("pricing_viewed") ?? 0 },
      { label: "Started sign-up", value: byName.get("signup_started") ?? 0 },
      { label: "Signed up", value: signups },
      { label: "Started a backtest", value: created },
      { label: "Completed a backtest", value: completed },
      { label: "Opened checkout", value: byName.get("checkout_started") ?? 0 },
      { label: "Paid", value: paid },
    ]} />
    <section className="mt-6 grid gap-6 xl:grid-cols-2">
      <article className="panel p-5 sm:p-6"><h2 className="text-lg font-semibold">Event funnel</h2><AdminTable label="Product events"><thead><tr><th className={adminTh}>Event</th><th className={adminTh}>People</th><th className={adminTh}>Total events</th></tr></thead><tbody>{funnel.map((row) => <tr key={row.name}><td className={`${adminTd} font-semibold`}>{row.name.replaceAll("_", " ")}</td><td className={adminTd}>{Number(row.people)}</td><td className={adminTd}>{Number(row.events)}</td></tr>)}</tbody></AdminTable></article>
      <article className="panel p-5 sm:p-6"><h2 className="text-lg font-semibold">Most viewed pages</h2><AdminTable label="Page views"><thead><tr><th className={adminTh}>Path</th><th className={adminTh}>Views</th></tr></thead><tbody>{topPaths.map((row) => <tr key={row.path}><td className={`${adminTd} font-mono text-xs`}>{row.path}</td><td className={adminTd}>{row._count}</td></tr>)}</tbody></AdminTable></article>
    </section>
    <article className="panel mt-6 p-5 sm:p-6"><h2 className="text-lg font-semibold">Recent feedback</h2><AdminTable label="Product feedback"><thead><tr><th className={adminTh}>Rating</th><th className={adminTh}>From</th><th className={adminTh}>Improve first</th><th className={adminTh}>Comment</th><th className={adminTh}>Session</th><th className={adminTh}>Received</th></tr></thead><tbody>{feedback.map((item) => <tr key={item.id}><td className={`${adminTd} font-semibold`}>{item.rating}/5</td><td className={`${adminTd} text-xs app-muted`}>{item.source === "prompt" ? "Popup" : "Session rating"}</td><td className={`${adminTd} text-xs`}>{FEEDBACK_AREAS.find((area) => area.key === item.area)?.label ?? "—"}</td><td className={`${adminTd} max-w-xl text-xs`}>{item.comment || "No comment"}</td><td className={`${adminTd} font-mono text-[10px] app-muted`}>{item.sessionId ?? "—"}</td><td className={`${adminTd} text-xs app-muted`}>{formatNewYorkDateTime(item.createdAt)}</td></tr>)}</tbody></AdminTable></article>
  </>;
}

/**
 * The path from first visit to payment, in order, over the same 30 days.
 * Each bar is relative to the first step; the percentage beside it is the
 * share of the step before, which is where a drop-off shows.
 */
function FunnelSteps({ steps }: { steps: Array<{ label: string; value: number }> }) {
  const top = Math.max(1, steps[0]?.value ?? 0);
  return (
    <article className="panel mt-6 p-5 sm:p-6">
      <h2 className="text-lg font-semibold">Sign-up funnel</h2>
      <p className="mt-1 text-xs app-muted">Last 30 days. Visits are counted per browser tab session; later steps per person.</p>
      <ol className="mt-5 grid gap-2.5">
        {steps.map((step, index) => {
          const previous = index ? steps[index - 1]!.value : null;
          const share = previous ? `${Math.round((step.value / previous) * 100)}% of previous step` : previous === 0 ? "—" : "";
          return (
            <li key={step.label} className="grid grid-cols-[minmax(0,160px)_minmax(0,1fr)_auto] items-center gap-3 text-sm">
              <span className="truncate">{step.label}</span>
              <span className="h-2.5 overflow-hidden rounded-full bg-[var(--app-panel-2)]">
                <span className="block h-full rounded-full bg-brand-400" style={{ width: `${Math.max(step.value ? 1 : 0, (step.value / top) * 100)}%` }} />
              </span>
              <span className="whitespace-nowrap text-right text-xs"><strong className="font-semibold">{step.value}</strong>{share && <span className="app-muted"> · {share}</span>}</span>
            </li>
          );
        })}
      </ol>
    </article>
  );
}
