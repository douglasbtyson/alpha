import { describe, expect, it } from "vitest";
import { auditToOpen, jumpFor } from "../src/lib/autoOpen";
import type { ActiveJob } from "../src/lib/types";

const job = (id: string, startedAt: string, status: ActiveJob["status"] = "running"): ActiveJob => ({
  id,
  status,
  started_at: startedAt,
  finished_at: status === "running" ? null : startedAt,
  last_event: null,
});

describe("opening a new audit by itself", () => {
  it("doesn't treat audits already running when the list first arrives as new", () => {
    const first = auditToOpen([job("a", "2026-12-03T10:00:00Z")], undefined);
    expect(first.open).toBeNull();
    expect(auditToOpen([job("a", "2026-12-03T10:00:00Z")], first.seen).open).toBeNull();
  });

  it("opens an audit that starts later, once", () => {
    const { seen } = auditToOpen([], undefined);
    const later = auditToOpen([job("b", "2026-12-03T10:05:00Z")], seen);
    expect(later.open?.id).toBe("b");
    expect(auditToOpen([job("b", "2026-12-03T10:05:00Z")], later.seen).open).toBeNull();
  });

  it("opens the newest of several new audits, and only running ones", () => {
    const seen = Date.parse("2026-12-03T10:00:00Z");
    const jobs = [job("old", "2026-12-03T09:00:00Z"), job("x", "2026-12-03T10:01:00Z"), job("y", "2026-12-03T10:02:00Z"), job("done", "2026-12-03T10:03:00Z", "matched")];
    const r = auditToOpen(jobs, seen);
    expect(r.open?.id).toBe("y");
    // Everything up to the newest is dealt with, so the older new one doesn't open afterwards.
    expect(r.seen).toBe(Date.parse("2026-12-03T10:03:00Z"));
    expect(auditToOpen(jobs, r.seen).open).toBeNull();
  });

  it("goes to the audit, except where it already shows or a screen is busy", () => {
    const a = job("abc", "2026-12-03T10:00:00Z");
    expect(jumpFor("/history", a, null)).toBe("open");
    expect(jumpFor("/report/older", a, "older")).toBe("open");
    expect(jumpFor("/backtap", a, null)).toBe("open");
    expect(jumpFor("/", a, null)).toBe("stay");
    expect(jumpFor("/report/abc", a, null)).toBe("stay");
    expect(jumpFor("/history", a, "abc")).toBe("stay");
    for (const busy of ["/scan", "/share", "/settings"]) expect(jumpFor(busy, a, null)).toBe("wait");
  });
});
