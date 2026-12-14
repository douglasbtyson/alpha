import { describe, expect, it } from "vitest";
import { bannerFor } from "../src/lib/banner";
import { sameStack, stackFor } from "../src/lib/stack";
import type { ActiveJob } from "../src/lib/types";

const job = (id: string, minute: number, status: ActiveJob["status"] = "running"): ActiveJob => ({
  id,
  status,
  started_at: `2026-12-10T05:${String(minute).padStart(2, "0")}:00Z`,
  finished_at: status === "running" ? null : "2026-12-10T05:59:00Z",
  last_event: null,
});

describe("several reviews running at once", () => {
  it("shows a running review alone when nothing else runs", () => {
    expect(stackFor("a", true, [job("a", 1)], [])).toEqual([]);
    expect(stackFor("a", true, [job("a", 1), job("b", 2, "done")], [])).toEqual([]);
  });

  it("puts them together, the page's own first, then the others newest first", () => {
    const jobs = [job("a", 1), job("b", 2), job("c", 3)];
    expect(stackFor("a", true, jobs, [])).toEqual(["a", "c", "b"]);
    expect(stackFor("c", true, jobs, [])).toEqual(["c", "b", "a"]);
  });

  it("doesn't start them together on a finished review's page", () => {
    expect(stackFor("a", false, [job("a", 1, "done"), job("b", 2)], [])).toEqual([]);
  });

  it("keeps them together as they finish, and adds ones that start meanwhile", () => {
    let shown = stackFor("a", true, [job("a", 1), job("b", 2)], []);
    expect(shown).toEqual(["a", "b"]);
    shown = stackFor("a", false, [job("a", 1, "done"), job("b", 2, "done")], shown);
    expect(shown).toEqual(["a", "b"]);
    shown = stackFor("a", false, [job("a", 1, "done"), job("b", 2, "done"), job("c", 4)], shown);
    expect(shown).toEqual(["a", "c", "b"]);
    // One the server no longer lists keeps its place after the ones it does.
    expect(stackFor("a", false, [job("c", 4, "done")], shown)).toEqual(["a", "c", "b"]);
    expect(sameStack(["a", "b"], ["a", "b"])).toBe(true);
    expect(sameStack(["a", "b"], ["b", "a"])).toBe(false);
  });

  it("leaves the reviews on screen together out of the status banner", () => {
    const jobs = [job("a", 1), job("b", 2), job("c", 3)];
    const now = Date.parse("2026-12-10T05:10:00Z");
    expect(bannerFor(jobs, { now, dismissed: new Set(), viewing: "a", together: ["a", "c"] })).toMatchObject({ kind: "running", jobId: "b", others: 0 });
    expect(bannerFor(jobs, { now, dismissed: new Set(), viewing: "a", together: ["a", "b", "c"] }).kind).toBe("none");
  });
});
