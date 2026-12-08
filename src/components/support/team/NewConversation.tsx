"use client";

import { AtSign, Loader2, PenLine, Search, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Modal } from "@/components/support/team/controls";
import {
  searchOutboundRecipients,
  sendingMailboxes,
  sendSupportEmail,
  startOutboundConversation,
} from "@/app/support-team/actions";
import { SUPPORT_PRIORITIES } from "@/lib/support-client";

/** id is empty for an address typed in that has no account. */
type Recipient = { id: string; email: string; displayName: string | null };
type Mailbox = { address: string; name: string };

const EMAIL_PATTERN = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
type SendResult = { ok: boolean; message?: string; conversationId?: string };

/**
 * Starting a conversation the customer did not.
 *
 * The inbox could only ever react: a thread began with a complaint, and there
 * was no way to tell a customer their session had been restored, or to follow
 * up a bug they reported a week ago. The recipient is chosen from real accounts
 * because that is what makes the message reachable — the widget finds a
 * conversation by the customer's user id.
 */
export function NewConversation({ variant = "small" }: { variant?: "small" | "compose" } = {}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Recipient[]>([]);
  const [searching, setSearching] = useState(false);
  const [recipient, setRecipient] = useState<Recipient | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState("normal");
  const [delivery, setDelivery] = useState<"email" | "chat">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mailboxes, setMailboxes] = useState<Mailbox[]>([]);
  const [from, setFrom] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || mailboxes.length) return;
    sendingMailboxes()
      .then((list) => {
        setMailboxes(list);
        setFrom((current) => current || list[0]?.address || "");
      })
      .catch(() => setMailboxes([]));
  }, [open, mailboxes.length]);

  const typedEmail = query.trim().toLowerCase();
  const canEmailTyped =
    EMAIL_PATTERN.test(typedEmail) && !results.some((found) => found.email.toLowerCase() === typedEmail);

  // Debounced, and every response checked against the query that is current by
  // the time it lands: a slow lookup for "sa" must not overwrite the results
  // for "sarah@".
  useEffect(() => {
    if (recipient) return;
    const term = query.trim();
    if (term.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    let cancelled = false;
    const timer = window.setTimeout(() => {
      searchOutboundRecipients(term)
        .then((found) => {
          if (!cancelled) setResults(found);
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, recipient]);

  function reset() {
    setQuery("");
    setResults([]);
    setRecipient(null);
    setSubject("");
    setBody("");
    setPriority("normal");
    setDelivery("email");
    setError(null);
  }

  function close() {
    setOpen(false);
    reset();
  }

  async function send() {
    if (!recipient || !body.trim()) return;
    setBusy(true);
    setError(null);
    const form = new FormData();
    if (recipient.id) form.set("userId", recipient.id);
    else form.set("to", recipient.email);
    form.set("from", from);
    form.set("subject", subject);
    form.set("body", body);
    form.set("priority", priority);
    try {
      const result: SendResult =
        delivery === "email" || !recipient.id
          ? await sendSupportEmail(form)
          : await startOutboundConversation(form);
      if (!result.ok) {
        setError(result.message ?? "The message could not be sent.");
        setBusy(false);
        return;
      }
      close();
      setBusy(false);
      if (result.conversationId) {
        router.push(`/support-team?conversation=${result.conversationId}`);
      }
      router.refresh();
    } catch {
      setError("The message could not be sent. Try again.");
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          window.setTimeout(() => searchRef.current?.focus(), 50);
        }}
        className={
          variant === "compose"
            ? "inline-flex items-center gap-3 whitespace-nowrap rounded-2xl bg-brand-500/20 px-6 py-4 text-sm font-semibold text-brand-200 shadow-sm transition-colors hover:bg-brand-500/30"
            : "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-brand-500 px-2.5 text-[11px] font-bold text-surface-950 transition-colors hover:bg-brand-400"
        }
      >
        <PenLine size={variant === "compose" ? 18 : 13} aria-hidden />
        {variant === "compose" ? "New message" : "New"}
      </button>

      <Modal open={open} onClose={close} title="New message">
        {recipient ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 rounded-lg bg-[var(--app-panel-2)] px-3 py-2">
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold">
                  {recipient.displayName ?? recipient.email.split("@")[0]}
                </span>
                <span className="block truncate font-mono text-[11px] app-muted">
                  {recipient.email}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setRecipient(null)}
                className="shrink-0 text-[11px] font-semibold text-brand-300 hover:underline"
              >
                Change
              </button>
            </div>

            <label className="block">
              <span className="text-[11px] font-semibold app-muted">
                Subject
              </span>
              <input
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                maxLength={160}
                placeholder="Message from support"
                className="mt-1 h-9 w-full rounded-lg border app-border bg-[var(--app-panel-2)] px-3 text-xs outline-none focus-visible:border-brand-400"
              />
            </label>

            {(delivery === "email" || !recipient.id) && mailboxes.length > 0 && (
              <label className="block">
                <span className="text-[11px] font-semibold app-muted">From</span>
                <select
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border app-border bg-[var(--app-panel-2)] px-2 text-xs outline-none focus-visible:border-brand-400"
                >
                  {mailboxes.map((mailbox) => (
                    <option key={mailbox.address} value={mailbox.address}>
                      {mailbox.name} &lt;{mailbox.address}&gt;
                    </option>
                  ))}
                </select>
              </label>
            )}

            {recipient.id && <div className="grid grid-cols-2 gap-2 rounded-lg border app-border bg-[var(--app-panel-2)] p-1">
              <button
                type="button"
                onClick={() => setDelivery("email")}
                className={`rounded-md px-2 py-2 text-xs font-semibold ${delivery === "email" ? "bg-brand-500 text-surface-950" : "app-muted hover:text-[var(--app-text)]"}`}
              >
                Email only
              </button>
              <button
                type="button"
                onClick={() => setDelivery("chat")}
                className={`rounded-md px-2 py-2 text-xs font-semibold ${delivery === "chat" ? "bg-brand-500 text-surface-950" : "app-muted hover:text-[var(--app-text)]"}`}
              >
                Support chat
              </button>
            </div>}

            <label className="block">
              <span className="text-[11px] font-semibold app-muted">
                Message
              </span>
              <textarea
                value={body}
                onChange={(event) => setBody(event.target.value)}
                rows={6}
                maxLength={8000}
                placeholder={
                  delivery === "email"
                    ? "Write the email the customer will receive."
                    : "Write the message the customer will see in their support panel."
                }
                className="mt-1 w-full resize-y rounded-lg border app-border bg-[var(--app-panel-2)] px-3 py-2 text-xs leading-5 outline-none focus-visible:border-brand-400"
              />
            </label>

            <label className="block">
              <span className="text-[11px] font-semibold app-muted">
                Priority
              </span>
              <select
                value={priority}
                onChange={(event) => setPriority(event.target.value)}
                className="mt-1 h-9 w-full rounded-lg border app-border bg-[var(--app-panel-2)] px-2 text-xs capitalize outline-none focus-visible:border-brand-400"
              >
                {SUPPORT_PRIORITIES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>

            {error && (
              <p className="text-[11px] font-semibold text-loss">{error}</p>
            )}

            <p className="text-[11px] leading-5 app-muted">
              {delivery === "email" || !recipient.id
                ? "Sends an email from the address above. Their reply comes back to that mailbox here."
                : "Support chat opens a conversation in the customer's support panel and emails them a notification."}
            </p>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={close}
                className="h-9 rounded-lg px-3 text-xs font-semibold app-muted hover:text-[var(--app-text)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={send}
                disabled={busy || !body.trim()}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-brand-500 px-4 text-xs font-bold text-surface-950 transition-colors hover:bg-brand-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy && (
                  <Loader2 size={13} className="animate-spin" aria-hidden />
                )}
                {delivery === "email" || !recipient.id ? "Send email" : "Send message"}
              </button>
            </div>
          </div>
        ) : (
          <div>
            <label className="block">
              <span className="text-[11px] font-semibold app-muted">
                Who are you contacting?
              </span>
              <span className="relative mt-1 block">
                <Search
                  size={14}
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 app-muted"
                />
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search accounts, or type any email address"
                  className="h-9 w-full rounded-lg border app-border bg-[var(--app-panel-2)] pl-9 pr-3 text-xs outline-none focus-visible:border-brand-400"
                />
              </span>
            </label>

            <div className="mt-3 min-h-[9rem]">
              {canEmailTyped && !searching && (
                <button
                  type="button"
                  onClick={() => {
                    setRecipient({ id: "", email: typedEmail, displayName: null });
                    setDelivery("email");
                    setError(null);
                  }}
                  className="mb-1 flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left transition-colors hover:bg-white/[0.04]"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-400/15 text-brand-200">
                    <AtSign size={14} aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold">Email {typedEmail}</span>
                    <span className="block truncate text-[11px] app-muted">Anyone, account or not</span>
                  </span>
                </button>
              )}
              {query.trim().length < 2 ? (
                <p className="py-10 text-center text-[11px] app-muted">
                  Type at least two characters to search accounts.
                </p>
              ) : searching ? (
                <p className="flex items-center justify-center gap-2 py-10 text-[11px] app-muted">
                  <Loader2 size={13} className="animate-spin" aria-hidden />{" "}
                  Searching
                </p>
              ) : results.length === 0 ? (
                canEmailTyped ? null : (
                  <p className="py-10 text-center text-[11px] app-muted">
                    No account matches “{query.trim()}”. Type a full email
                    address to email someone without an account.
                  </p>
                )
              ) : (
                <ul className="divide-y app-border">
                  {results.map((found) => (
                    <li key={found.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setRecipient(found);
                          setError(null);
                        }}
                        className="flex w-full items-center gap-3 px-1 py-2.5 text-left transition-colors hover:bg-white/[0.04]"
                      >
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-400/15 text-brand-200">
                          <UserRound size={14} aria-hidden />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-semibold">
                            {found.displayName ?? found.email.split("@")[0]}
                          </span>
                          <span className="block truncate font-mono text-[11px] app-muted">
                            {found.email}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
