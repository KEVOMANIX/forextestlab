import "server-only";

import type { Prisma } from "@/generated/prisma/client";

/**
 * The company addresses the support inbox works as.
 *
 * Every address on the domain already reaches the inbox (the apex MX points at
 * Resend inbound), so this list only decides what the team can send *from* and
 * which mailboxes the rail shows even before they have mail. An address that
 * receives mail without being listed still gets its own mailbox.
 *
 * SUPPORT_MAILBOXES overrides the default as `local:Display name,local:Name`.
 */
export type Mailbox = { address: string; name: string };

const DEFAULT_MAILBOXES =
  "support:ForexTestLab Support,kelvin:Kelvin at ForexTestLab,hello:ForexTestLab,info:ForexTestLab,partners:ForexTestLab Partnerships,billing:ForexTestLab Billing,admin:ForexTestLab";

function bareAddress(value: string): string {
  const match = value.match(/<([^>]+)>/);
  return (match?.[1] ?? value).trim().toLowerCase();
}

/** The site's own sending address; threads with no mailbox belong to it. */
export function defaultMailboxAddress(): string {
  const configured = process.env.RESEND_FROM_EMAIL?.trim() || process.env.CONTACT_FROM_EMAIL?.trim();
  return configured ? bareAddress(configured) : "support@forextestlab.com";
}

export function mailboxDomain(): string {
  return defaultMailboxAddress().split("@")[1] ?? "forextestlab.com";
}

export function configuredMailboxes(): Mailbox[] {
  const domain = mailboxDomain();
  const raw = process.env.SUPPORT_MAILBOXES?.trim() || DEFAULT_MAILBOXES;
  const seen = new Set<string>();
  const list: Mailbox[] = [];
  for (const entry of raw.split(",")) {
    const [local, ...rest] = entry.split(":");
    const part = local?.trim().toLowerCase();
    if (!part || !/^[a-z0-9._+-]+$/.test(part)) continue;
    const address = `${part}@${domain}`;
    if (seen.has(address)) continue;
    seen.add(address);
    list.push({ address, name: rest.join(":").trim() || "ForexTestLab" });
  }
  const fallback = defaultMailboxAddress();
  if (!seen.has(fallback)) list.unshift({ address: fallback, name: "ForexTestLab Support" });
  return list;
}

/** A configured mailbox by address, or null for anything the team may not send as. */
export function findMailbox(address: string | null | undefined): Mailbox | null {
  if (!address) return null;
  const wanted = bareAddress(address);
  return configuredMailboxes().find((mailbox) => mailbox.address === wanted) ?? null;
}

/** The address a thread replies from: its own mailbox when it is on our domain, else the default. */
export function replyMailbox(stored: string | null | undefined): Mailbox {
  const domain = mailboxDomain();
  const address = stored ? bareAddress(stored) : defaultMailboxAddress();
  const known = findMailbox(address);
  if (known) return known;
  if (address.endsWith(`@${domain}`)) return { address, name: "ForexTestLab" };
  return findMailbox(defaultMailboxAddress()) ?? { address: defaultMailboxAddress(), name: "ForexTestLab Support" };
}

/** The first recipient on our domain, which is the mailbox inbound mail was sent to. */
export function inboundMailbox(recipients: string[]): string | null {
  const domain = mailboxDomain();
  const ours = recipients.map(bareAddress).find((address) => address.endsWith(`@${domain}`));
  return ours ?? null;
}

/** Conversations in a mailbox; the default one also owns threads from before mailboxes existed. */
export function mailboxWhere(mailbox: string | null): Prisma.SupportConversationWhereInput {
  const fallback = defaultMailboxAddress();
  if (!mailbox || mailbox === fallback) {
    return { OR: [{ mailbox: null }, { mailbox: fallback }] };
  }
  return { mailbox };
}
