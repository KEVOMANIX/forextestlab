import { NextResponse } from "next/server";
import { z } from "zod";

import { consumeVerifiedCode } from "@/lib/auth/password-code";
import { isStrongPassword } from "@/lib/auth/password-security";
import { passwordChangedEmail } from "@/lib/lifecycle-email";
import { accountName, sendLifecycleEmail } from "@/lib/lifecycle-send";
import { rateLimit } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({ password: z.string().min(1).max(200) });

/** Sets a new password once the emailed code has been confirmed. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user?.email) return NextResponse.json({ message: "Sign in again to change your password." }, { status: 401 });
  if (!rateLimit(`password-set:${user.id}`, 10, 60 * 60_000).ok) {
    return NextResponse.json({ message: "Too many tries. Try again in an hour." }, { status: 429 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !isStrongPassword(parsed.data.password)) {
    return NextResponse.json({ message: "Your new password does not meet all security requirements." }, { status: 400 });
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ message: "Password changes are temporarily unavailable." }, { status: 503 });
  if (!(await consumeVerifiedCode(user.id))) {
    return NextResponse.json({ message: "Your code has expired. Send a new one and try again.", expired: true }, { status: 400 });
  }
  const { error } = await admin.auth.admin.updateUserById(user.id, { password: parsed.data.password });
  if (error) return NextResponse.json({ message: error.message }, { status: 400 });

  const at = new Date();
  await sendLifecycleEmail(`password:${user.id}:${at.getTime()}`, user.email,
    passwordChangedEmail({ name: accountName(user), email: user.email, at }));
  return NextResponse.json({ ok: true });
}
