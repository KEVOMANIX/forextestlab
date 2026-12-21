import { describe, expect, it } from "vitest";

import { promptEligible } from "./prompt";

const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 21);

describe("promptEligible", () => {
  it("waits until the account is three days old", () => {
    expect(promptEligible({ now, accountCreatedAt: now - 2 * DAY, lastPromptAnswerAt: null, lastAnyFeedbackAt: null })).toBe(false);
    expect(promptEligible({ now, accountCreatedAt: now - 4 * DAY, lastPromptAnswerAt: null, lastAnyFeedbackAt: null })).toBe(true);
  });
  it("skips people who answered in the last 60 days", () => {
    expect(promptEligible({ now, accountCreatedAt: now - 400 * DAY, lastPromptAnswerAt: now - 30 * DAY, lastAnyFeedbackAt: now - 30 * DAY })).toBe(false);
    expect(promptEligible({ now, accountCreatedAt: now - 400 * DAY, lastPromptAnswerAt: now - 61 * DAY, lastAnyFeedbackAt: now - 61 * DAY })).toBe(true);
  });
  it("skips people who rated a session in the last two weeks", () => {
    expect(promptEligible({ now, accountCreatedAt: now - 400 * DAY, lastPromptAnswerAt: null, lastAnyFeedbackAt: now - 5 * DAY })).toBe(false);
  });
});
