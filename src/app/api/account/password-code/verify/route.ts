import { NextResponse } from "next/server";
import { z } from "zod";

import { CODE_LENGTH, verifyPasswordCode } from "@/lib/auth/password-code";
import { rateLimit } from "@/lib/rate-limit";
import { getCurrentUser } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({ code: z.string().regex(new RegExp(`^\\d{${CODE_LENGTH}}$`)) });
const MESSAGES = {
  wrong: "That code isn't right. Check the email and try again.",
  expired: "That code has expired. Send a new one.",
  locked: "Too many wrong tries. Send a new code.",
} as const;

/** Confirms the emailed code before the password fields are shown. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ message: "Sign in again to change your password." }, { status: 401 });
  if (!rateLimit(`password-code-verify:${user.id}`, 20, 60 * 60_000).ok) {
    return NextResponse.json({ message: "Too many tries. Try again in an hour." }, { status: 429 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: `Enter the ${CODE_LENGTH}-digit code.` }, { status: 400 });
  const result = await verifyPasswordCode(user.id, parsed.data.code);
  if (result !== "ok") return NextResponse.json({ message: MESSAGES[result], result }, { status: 400 });
  return NextResponse.json({ ok: true });
}
