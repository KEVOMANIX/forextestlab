import { describe, expect, it } from "vitest";

import { groupThreads, monthLabel, parseThreads, threadTitle, type AnalystThread } from "./analyst-threads";

const NOW = new Date(2026, 9, 27, 15).getTime();
const DAY = 86_400_000;

function thread(id: string, updatedAt: number, extra: Partial<AnalystThread> = {}): AnalystThread {
  return { id, title: `Chat ${id}`, sessionId: null, pinned: false, updatedAt, messages: [], ...extra };
}

describe("AI Analyst saved chats", () => {
  it("titles a chat from the first line of its question", () => {
    expect(threadTitle("  Why do I lose on EUR/USD?\nmore detail")).toBe("Why do I lose on EUR/USD?");
    expect(threadTitle("x".repeat(80))).toHaveLength(60);
  });

  it("drops anything malformed from storage", () => {
    const good = thread("a", NOW);
    expect(parseThreads(JSON.stringify([good, { id: 1 }, null, { ...good, id: "b", messages: [{ role: "x", text: "" }] }]))).toEqual([good]);
    expect(parseThreads("not json")).toEqual([]);
    expect(parseThreads(null)).toEqual([]);
  });

  it("groups chats into pinned, today, this week and then by month, filtered by search", () => {
    const threads = [thread("a", NOW - 1000), thread("b", NOW - 3 * DAY), thread("c", NOW - 30 * DAY), thread("e", NOW - 32 * DAY), thread("f", NOW - 290 * DAY), thread("d", NOW - 40 * DAY, { pinned: true, title: "Gold review" })];
    const groups = groupThreads(threads, "", NOW);
    expect([groups.pinned, groups.today, groups.week].map((group) => group.map((item) => item.id))).toEqual([["d"], ["a"], ["b"]]);
    expect(groups.months.map((month) => [month.label, month.threads.map((item) => item.id)])).toEqual([["September", ["c", "e"]], ["January", ["f"]]]);
    expect(monthLabel(new Date(2025, 11, 3).getTime(), NOW)).toBe("December 2025");
    expect(groupThreads(threads, "gold", NOW).pinned.map((item) => item.id)).toEqual(["d"]);
    expect(groupThreads(threads, "gold", NOW).today).toEqual([]);
  });
});

describe("AI Analyst chat titles", () => {
  it("capitalises and brings early review titles into the current form", async () => {
    const { displayTitle, isReviewTitle } = await import("./analyst-threads");
    expect(displayTitle("do i have an edge across all my sessions?")).toBe("Do i have an edge across all my sessions?");
    expect(displayTitle('Review my "EUR/USD · Dec 2025" session: what worked, what c…')).toBe("Review · EUR/USD · Dec 2025");
    expect(isReviewTitle("Review · GBP/USD · Dec 2025")).toBe(true);
    expect(isReviewTitle("Why do I lose on Fridays?")).toBe(false);
  });
});
