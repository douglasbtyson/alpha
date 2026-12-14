import { afterEach, describe, expect, it } from "vitest";
import { LANDING, finishedBetween, followFrom, keepLanding, landingNow, takeLanding } from "../src/lib/landing";
import type { ActiveJob } from "../src/lib/types";

const job = (id: string, status: ActiveJob["status"], extra: Partial<ActiveJob> = {}): ActiveJob => ({ id, status, started_at: "2026-12-14T12:00:00Z", finished_at: null, last_event: null, ...extra });

describe("a review that has just finished, followed to its place", () => {
  afterEach(() => keepLanding(null));
  it("is the one that was in progress and is now done, with the block as it last showed it", () => {
    const before = [job("a", "running", { subject: "Shark on Flooded I-95" })];
    const after = [job("a", "done", { result: { report_id: "r1" } })];
    expect(finishedBetween(before, after, undefined, 5)).toMatchObject({ id: "a", reportId: "r1", at: 5, held: { id: "a", titles: ["Shark on Flooded I-95"] } });
    // Still running, failed, reviewed before, or nothing changed: nothing to follow.
    expect(finishedBetween(before, before, undefined, 5)).toBeNull();
    expect(finishedBetween(before, [job("a", "running")], undefined, 5)).toBeNull();
    expect(finishedBetween(before, [job("a", "error")], undefined, 5)).toBeNull();
    expect(finishedBetween(before, [job("a", "matched")], undefined, 5)).toBeNull();
    expect(finishedBetween([], after, undefined, 5)).toBeNull();
  });
  it("is followed on HQ, named in a notice on a review's page, and left alone anywhere else", () => {
    expect(followFrom("/history")).toBe("hq");
    expect(followFrom("/")).toBe("notice");
    expect(followFrom("/report/abc")).toBe("notice");
    expect(followFrom("/settings")).toBe("stay");
    expect(followFrom("/backtap")).toBe("stay");
  });
  it("waits for HQ to pick it up, once, while it's fresh", () => {
    const l = finishedBetween([job("a", "running")], [job("a", "done")], undefined, 1000)!;
    keepLanding(l);
    expect(landingNow(1000 + LANDING.stale + 1)).toBeNull();
    expect(landingNow(2000)).toBe(l);
    expect(takeLanding(2000)).toBe(l);
    expect(takeLanding(2000)).toBeNull();
  });
});
