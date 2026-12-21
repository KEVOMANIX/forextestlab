import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/db";
import { FEEDBACK_AREAS, promptEligible } from "@/lib/feedback/prompt";
import { getCurrentUser } from "@/lib/supabase/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const areaKeys = FEEDBACK_AREAS.map((area) => area.key) as [string, ...string[]];
const comment = z.string().trim().max(1000).optional();
const schema = z.union([
  // Rating a finished backtest.
  z.object({ sessionId: z.string().min(1).max(80), rating: z.number().int().min(1).max(5), comment }),
  // The occasional in-app prompt.
  z.object({ source: z.literal("prompt"), rating: z.number().int().min(1).max(5), area: z.enum(areaKeys).optional(), comment }),
]);

/** Whether the signed-in trader may be shown the feedback prompt now. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ eligible: false });
  const [lastPrompt, lastAny] = await Promise.all([
    prisma.productFeedback.findFirst({ where: { userId: user.id, source: "prompt" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    prisma.productFeedback.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
  ]);
  const created = user.created_at ? Date.parse(user.created_at) : NaN;
  const eligible = promptEligible({
    now: Date.now(),
    accountCreatedAt: Number.isFinite(created) ? created : null,
    lastPromptAnswerAt: lastPrompt?.createdAt.getTime() ?? null,
    lastAnyFeedbackAt: lastAny?.createdAt.getTime() ?? null,
  });
  return NextResponse.json({ eligible }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false }, { status: 401 });
  if (!rateLimit(`feedback:${user.id}:${clientIp(request)}`, 10, 86_400_000).ok) return NextResponse.json({ ok: false }, { status: 429 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });
  const data = parsed.data;

  if ("source" in data) {
    await prisma.productFeedback.create({
      data: { userId: user.id, source: "prompt", rating: data.rating, area: data.area ?? null, comment: data.comment || null },
    });
    return NextResponse.json({ ok: true });
  }

  const session = await prisma.backtestSession.findFirst({ where: { id: data.sessionId, userId: user.id }, select: { id: true } });
  if (!session) return NextResponse.json({ ok: false }, { status: 404 });
  const existing = await prisma.productFeedback.findFirst({ where: { sessionId: session.id, userId: user.id }, select: { id: true } });
  if (existing) await prisma.productFeedback.update({ where: { id: existing.id }, data: { rating: data.rating, comment: data.comment || null } });
  else await prisma.productFeedback.create({ data: { userId: user.id, sessionId: session.id, rating: data.rating, comment: data.comment || null } });
  return NextResponse.json({ ok: true });
}
