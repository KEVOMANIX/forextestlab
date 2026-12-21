import { NextResponse } from "next/server";

import { CODE_TTL_MINUTES, issuePasswordCode } from "@/lib/auth/password-code";
import { sendBrandedEmail } from "@/lib/contact-email";
import { passwordCodeEmail } from "@/lib/lifecycle-email";
import { accountName } from "@/lib/lifecycle-send";
import { rateLimit } from "@/lib/rate-limit";
import { getCurrentUser } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Emails the signed-in account a 6-digit code for changing its password. */
export async function POST() {
  const user = await getCurrentUser();
  if (!user?.email) return NextResponse.json({ message: "Sign in again to change your password." }, { status: 401 });
  if (!rateLimit(`password-code:${user.id}`, 5, 60 * 60_000).ok) {
    return NextResponse.json({ message: "Too many codes requested. Try again in an hour." }, { status: 429 });
  }
  const code = await issuePasswordCode(user.id);
  const email = passwordCodeEmail({ name: accountName(user), code, minutes: CODE_TTL_MINUTES });
  try {
    await sendBrandedEmail({ to: user.email, subject: email.subject, text: email.text, options: email.options });
  } catch {
    return NextResponse.json({ message: "We couldn't send the code. Try again in a minute." }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
