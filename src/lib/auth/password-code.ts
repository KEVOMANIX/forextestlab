import "server-only";

import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

import { prisma } from "@/lib/db";

/**
 * Codes that confirm a signed-in trader before their password changes.
 * Six digits, 10 minutes, 5 wrong tries; once confirmed, the new password must
 * be set within 15 minutes. Only an HMAC of the code is stored.
 */
export const CODE_LENGTH = 6;
export const CODE_TTL_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const VERIFIED_WINDOW_MS = 15 * 60_000;

function hash(userId: string, code: string): string {
  const secret = process.env.SUPABASE_SECRET_KEY ?? process.env.DATABASE_URL ?? "forextestlab";
  return createHmac("sha256", secret).update(`password-code:${userId}:${code}`).digest("hex");
}

export async function issuePasswordCode(userId: string): Promise<string> {
  const code = String(randomInt(0, 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, "0");
  const data = { codeHash: hash(userId, code), expiresAt: new Date(Date.now() + CODE_TTL_MINUTES * 60_000), attempts: 0, verifiedAt: null, createdAt: new Date() };
  await prisma.passwordChangeCode.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  return code;
}

export type CodeCheck = "ok" | "wrong" | "expired" | "locked";

export async function verifyPasswordCode(userId: string, code: string): Promise<CodeCheck> {
  const row = await prisma.passwordChangeCode.findUnique({ where: { userId } });
  if (!row || row.expiresAt.getTime() < Date.now()) return "expired";
  if (row.attempts >= MAX_ATTEMPTS) return "locked";
  const expected = Buffer.from(row.codeHash, "hex");
  const given = Buffer.from(hash(userId, code), "hex");
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    const updated = await prisma.passwordChangeCode.update({ where: { userId }, data: { attempts: { increment: 1 } } });
    return updated.attempts >= MAX_ATTEMPTS ? "locked" : "wrong";
  }
  await prisma.passwordChangeCode.update({ where: { userId }, data: { verifiedAt: new Date() } });
  return "ok";
}

/** True once, for a code confirmed in the last 15 minutes; the code is then used up. */
export async function consumeVerifiedCode(userId: string): Promise<boolean> {
  const row = await prisma.passwordChangeCode.findUnique({ where: { userId } });
  if (!row?.verifiedAt || Date.now() - row.verifiedAt.getTime() > VERIFIED_WINDOW_MS) return false;
  const deleted = await prisma.passwordChangeCode.deleteMany({ where: { userId, verifiedAt: row.verifiedAt } });
  return deleted.count === 1;
}
