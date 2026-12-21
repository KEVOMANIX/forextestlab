/** The occasional "How's it going?" prompt: who sees it, and how often. */

export const FEEDBACK_AREAS = [
  { key: "replay", label: "Chart & replay" },
  { key: "speed", label: "Speed" },
  { key: "markets", label: "Markets & data" },
  { key: "analytics", label: "Analytics" },
  { key: "strategy", label: "Strategy Lab & AI" },
  { key: "pricing", label: "Pricing" },
  { key: "other", label: "Something else" },
] as const;
export type FeedbackArea = (typeof FEEDBACK_AREAS)[number]["key"];

const DAY = 86_400_000;
/** New accounts get a few days to find their feet before being asked. */
export const MIN_ACCOUNT_AGE_MS = 3 * DAY;
/** After answering the prompt, don't ask again for this long. */
export const ANSWERED_COOLDOWN_MS = 60 * DAY;
/** Any feedback (including a session rating) this recent also skips the prompt. */
export const RECENT_FEEDBACK_MS = 14 * DAY;
/** "Not now" or closing it: ask again no sooner than this (kept in the browser). */
export const DISMISS_SNOOZE_MS = 21 * DAY;
/** Of the visits that qualify, only this share shows the prompt. */
export const SHOW_CHANCE = 0.3;
/** Seconds on a page before the prompt may appear, so it never greets a fresh page load. */
export const SHOW_AFTER_MS = 45_000;

export function promptEligible(input: {
  now: number;
  accountCreatedAt: number | null;
  lastPromptAnswerAt: number | null;
  lastAnyFeedbackAt: number | null;
}): boolean {
  if (input.accountCreatedAt === null || input.now - input.accountCreatedAt < MIN_ACCOUNT_AGE_MS) return false;
  if (input.lastPromptAnswerAt !== null && input.now - input.lastPromptAnswerAt < ANSWERED_COOLDOWN_MS) return false;
  if (input.lastAnyFeedbackAt !== null && input.now - input.lastAnyFeedbackAt < RECENT_FEEDBACK_MS) return false;
  return true;
}
