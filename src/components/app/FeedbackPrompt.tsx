"use client";

import { CheckCircle2, X } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { DISMISS_SNOOZE_MS, FEEDBACK_AREAS, SHOW_AFTER_MS, SHOW_CHANCE, type FeedbackArea } from "@/lib/feedback/prompt";

const SNOOZE_KEY = "ftl-feedback-snooze-until";
const ROLL_KEY = "ftl-feedback-roll";
const FACES = ["😞", "🙁", "😐", "🙂", "😍"] as const;
const LABELS = ["Poor", "Not great", "Okay", "Good", "Great"] as const;

/** Pages where a trader is busy (a replay, an open strategy) never show the prompt. */
function calmPage(pathname: string): boolean {
  return !pathname.startsWith("/app/backtest") && !pathname.startsWith("/app/ai") && !pathname.startsWith("/app/strategies");
}

/**
 * The occasional "How's ForexTestLab working for you?" card.
 *
 * It shows rarely: only to accounts the server says are due (3+ days old, no
 * answer in 60 days, no session rating in 14), only on about 30% of browser
 * sessions, only after 45 seconds on a calm page, and never again for 21 days
 * after "Not now". `?feedback=1` shows it straight away, for checking the design.
 */
export function FeedbackPrompt() {
  const pathname = usePathname();
  const search = useSearchParams();
  const forced = search.get("feedback") === "1";
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [area, setArea] = useState<FeedbackArea | null>(null);
  const [comment, setComment] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const calm = calmPage(pathname);

  useEffect(() => {
    if (open || (!forced && !calm)) return;
    if (!forced) {
      try {
        if (Number(localStorage.getItem(SNOOZE_KEY) ?? 0) > Date.now()) return;
        let roll = sessionStorage.getItem(ROLL_KEY);
        if (!roll) {
          roll = Math.random() < SHOW_CHANCE ? "show" : "skip";
          sessionStorage.setItem(ROLL_KEY, roll);
        }
        if (roll !== "show") return;
      } catch {
        return;
      }
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const response = await fetch("/api/feedback", { cache: "no-store" }).catch(() => null);
      const body = (await response?.json().catch(() => null)) as { eligible?: boolean } | null;
      if (!cancelled && (forced || body?.eligible)) setOpen(true);
    }, forced ? 300 : SHOW_AFTER_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [calm, forced, open]);

  function snooze() {
    try {
      localStorage.setItem(SNOOZE_KEY, String(Date.now() + DISMISS_SNOOZE_MS));
      sessionStorage.setItem(ROLL_KEY, "skip");
    } catch {
      // Private mode: it simply may appear again next session.
    }
    setOpen(false);
  }

  async function send() {
    if (!rating) return;
    setState("sending");
    const response = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: "prompt", rating, ...(area ? { area } : {}), ...(comment.trim() ? { comment: comment.trim() } : {}) }),
    }).catch(() => null);
    if (!response?.ok) {
      setState("error");
      return;
    }
    setState("sent");
    try {
      sessionStorage.setItem(ROLL_KEY, "skip");
    } catch {}
    window.setTimeout(() => setOpen(false), 2600);
  }

  if (!open) return null;

  return (
    <section
      role="dialog"
      aria-labelledby="feedback-prompt-title"
      className="feedback-prompt fixed inset-x-3 bottom-3 z-50 rounded-2xl border app-border bg-[var(--app-panel-solid)] p-4 shadow-2xl sm:inset-x-auto sm:bottom-6 sm:left-6 sm:w-[22rem] lg:left-auto lg:right-6 lg:bottom-24"
    >
      {state === "sent" ? (
        <div className="flex items-center gap-3 py-1 text-sm">
          <CheckCircle2 className="shrink-0 text-brand-300" size={22} aria-hidden />
          <div>
            <p className="font-semibold">Thank you!</p>
            <p className="mt-0.5 text-xs app-muted">We read every answer. It shapes what we build next.</p>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="feedback-prompt-title" className="text-sm font-semibold">How&apos;s ForexTestLab working for you?</h2>
              <p className="mt-0.5 text-xs app-muted">Takes ten seconds. It helps us decide what to fix next.</p>
            </div>
            <button type="button" onClick={snooze} aria-label="Close" className="-mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg app-muted transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]">
              <X size={16} aria-hidden />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Your experience">
            {FACES.map((face, index) => {
              const value = index + 1;
              const selected = rating === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={LABELS[index]}
                  title={LABELS[index]}
                  onClick={() => setRating(value)}
                  className={`flex flex-col items-center gap-0.5 rounded-xl border py-2 transition-colors ${selected ? "border-brand-400 bg-brand-400/15" : "app-border hover:bg-[var(--app-hover)]"}`}
                >
                  <span className={`text-xl leading-none transition-transform ${selected ? "scale-110" : rating ? "opacity-50" : ""}`} aria-hidden>{face}</span>
                  <span className="text-[9px] font-medium app-muted">{LABELS[index]}</span>
                </button>
              );
            })}
          </div>

          {rating > 0 && (
            <div className="mt-4">
              <p className="text-xs font-semibold">{rating >= 4 ? "What could make it even better?" : "What should we improve first?"}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {FEEDBACK_AREAS.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={area === option.key}
                    onClick={() => setArea(area === option.key ? null : option.key)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${area === option.key ? "border-brand-400 bg-brand-400/15 text-brand-300" : "app-border app-muted hover:text-[var(--app-text)]"}`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <textarea
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                maxLength={1000}
                rows={3}
                placeholder="Tell us more (optional)"
                className="app-input mt-3 w-full resize-none text-sm"
              />
            </div>
          )}

          <div className="mt-3 flex items-center justify-between gap-2">
            <button type="button" onClick={snooze} className="rounded-lg px-2 py-1.5 text-xs font-medium app-muted transition-colors hover:text-[var(--app-text)]">Not now</button>
            <div className="flex items-center gap-2">
              {state === "error" && <span className="text-[11px] text-loss">Couldn&apos;t send. Try again.</span>}
              <button type="button" onClick={send} disabled={!rating || state === "sending"} className="btn-primary px-4 py-2 text-xs disabled:opacity-40">
                {state === "sending" ? "Sending…" : "Send"}
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
