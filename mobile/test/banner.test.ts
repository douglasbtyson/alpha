import { describe, expect, it } from "vitest";
import { SHOW_FINISHED_MS, SHOWN_FINDINGS, bannerFor, justFinished, keepLastLine, progressLine, progressStatus, runningAlerts, runningFinding, runningFindings, runningTitle, seenFinished } from "../src/lib/banner";
import type { ActiveJob } from "../src/lib/types";

const now = Date.parse("2026-12-03T12:00:00Z");
const at = (secondsAgo: number) => new Date(now - secondsAgo * 1000).toISOString();
const opts = { now, dismissed: new Set<string>(), viewing: null };

const running = (id: string, startedAgo: number, event: ActiveJob["last_event"] = null): ActiveJob => ({ id, status: "running", started_at: at(startedAgo), finished_at: null, last_event: event });
const done = (id: string, finishedAgo: number, result: ActiveJob["result"]): ActiveJob => ({ id, status: "done", started_at: at(finishedAgo + 60), finished_at: at(finishedAgo), last_event: null, result });

describe("check status banner", () => {
  it("shows nothing when no check is running or just finished", () => {
    expect(bannerFor([], opts)).toEqual({ kind: "none" });
    expect(bannerFor([done("a", SHOW_FINISHED_MS / 1000 + 5, { report_id: "a", rating: "mixed", trust_score: 55 })], opts)).toEqual({ kind: "none" });
  });

  it("shows the newest running check with its time and latest step", () => {
    const b = bannerFor([running("old", 80), running("new", 45, { type: "search", query: "shark highway" })], opts);
    expect(b).toEqual({ kind: "running", jobId: "new", others: 1, elapsed: "45s", step: "Searched: “shark highway”", verdict: null });
    expect(bannerFor([running("x", 125)], opts)).toMatchObject({ elapsed: "2:05", step: null });
  });

  it("says the verdict as soon as its headline is written, while the rest is still being written", () => {
    const job: ActiveJob = { ...running("v", 24), verdict: { rating: "untrustworthy", trust_score: 12, headline: "Copycat store selling fake Ray-Bans", tag: "Likely scam store" } };
    expect(bannerFor([job], opts)).toMatchObject({ kind: "running", elapsed: "24s", verdict: { title: "Likely scam store · 18", headline: "Copycat store selling fake Ray-Bans", tone: "bad" } });
    // Without a tag (or from a report written before tags), the rating's word.
    const plain: ActiveJob = { ...running("p", 5), verdict: { rating: "mostly_trustworthy", trust_score: 78, headline: "Real photo, right date" } };
    expect(bannerFor([plain], opts)).toMatchObject({ verdict: { title: "Mostly trustworthy · 89" } });
    // Older servers send no verdict.
    expect(bannerFor([running("o", 5)], opts)).toMatchObject({ verdict: null });
  });

  it("keeps the latest line while a search's result count is the newest event (older servers)", () => {
    const search: ActiveJob["last_event"] = { type: "search", query: "shark highway" };
    const kept = keepLastLine([running("r", 30, search)], [running("r", 30, { type: "results", count: 8 })]);
    expect(bannerFor(kept, opts)).toMatchObject({ kind: "running", step: "Searched: “shark highway”" });
    // The next line replaces it.
    const next = keepLastLine(kept, [running("r", 30, { type: "fetch", url: "https://example.com/story" })]);
    expect(bannerFor(next, opts)).toMatchObject({ step: "Reading example.com" });
    // A check seen for the first time keeps what the server sent; finished checks pass through.
    const fresh = [running("n", 5, { type: "results", count: 3 }), done("d", 5, { report_id: "d", rating: "mixed", trust_score: 55 })];
    expect(keepLastLine(kept, fresh)).toEqual(fresh);
  });

  it("announces a finished check's verdict for a minute", () => {
    const b = bannerFor([done("j1", 10, { report_id: "j1", rating: "questionable", trust_score: 38, headline: "Likely AI-made ad" })], opts);
    expect(b).toEqual({ kind: "done", jobId: "j1", reportId: "j1", title: "Questionable · 57", headline: "Likely AI-made ad", tone: "warn", score: 38, rating: "questionable" });
    const nothing = bannerFor([done("j2", 5, { report_id: "j2", rating: "nothing_to_check", trust_score: 50, headline: "A chat" })], opts);
    expect(nothing).toMatchObject({ title: "Nothing to verify", tone: "neutral" });
    const matched = bannerFor([{ ...done("j3", 5, { report_id: "earlier", rating: "untrustworthy", trust_score: 8, headline: "Recycled hoax", matched: true }), status: "matched" }], opts);
    expect(matched).toMatchObject({ kind: "done", reportId: "earlier", title: "Reviewed before: Untrustworthy · 12" });
    const failed = bannerFor([{ ...done("j4", 5, null), status: "error", error: "No screenshot received." }], opts);
    expect(failed).toEqual({ kind: "failed", jobId: "j4", message: "No screenshot received." });
  });

  it("prefers a running check over a finished one", () => {
    expect(bannerFor([done("d", 5, { report_id: "d", rating: "mixed", trust_score: 55 }), running("r", 10)], opts).kind).toBe("running");
  });

  it("hides checks you dismissed or are already looking at", () => {
    const jobs = [running("r", 10), done("d", 5, { report_id: "rep", rating: "mixed", trust_score: 55 })];
    expect(bannerFor(jobs, { ...opts, viewing: "r" }).kind).toBe("done");
    expect(bannerFor(jobs, { ...opts, viewing: "r", dismissed: new Set(["d"]) }).kind).toBe("none");
    expect(bannerFor([jobs[1]!], { ...opts, viewing: "rep" }).kind).toBe("none");
  });
});

describe("HQ's in-progress line", () => {
  it("says nothing with no review in progress (the spheres float there instead)", () => {
    expect(progressLine([])).toBeNull();
    expect(progressLine([done("d", 5, { report_id: "d", rating: "mixed", trust_score: 55 })])).toBeNull();
  });

  it("says a review is in progress, then its title as soon as its report names it", () => {
    expect(progressLine([running("r", 10)])).toEqual({ id: "r", ids: ["r"], label: "Review in progress", titles: [], finding: null, findings: [], alerts: [], step: null, since: at(10), portrait: null });
    const named: ActiveJob = { ...running("r", 12), subject: "Instagram ad for 90%-off designer handbags" };
    expect(progressLine([named])).toMatchObject({ id: "r", ids: ["r"], label: "Review in progress", titles: ["90%-Off Designer Handbags"] });
  });

  it("names the newest first, and its ✕ cancels the newest", () => {
    const older: ActiveJob = { ...running("old", 80), subject: "Shark on a flooded I-95" };
    const newer: ActiveJob = { ...running("new", 20), subject: "Dallas airport iPad theft" };
    expect(progressLine([older, newer, done("d", 5, null)])).toMatchObject({
      id: "new",
      ids: ["new", "old"],
      label: "2 reviews in progress",
      titles: ["Dallas Airport iPad Theft", "Shark on a Flooded I-95"],
      since: at(20),
    });
    // One not named yet is left out of the titles.
    expect(progressLine([older, running("new", 20)])).toMatchObject({ id: "new", titles: ["Shark on a Flooded I-95"] });
  });

  it("uses the title the review's own screen drew when the server doesn't send one (servers from before it)", () => {
    const kept = (id: string) => (id === "r" ? "Shark on Flooded I-95" : null);
    expect(progressLine([running("r", 10)], kept)).toMatchObject({ titles: ["Shark on Flooded I-95"] });
    expect(runningTitle(running("q", 10), kept)).toBeNull();
    expect(runningTitle({ ...running("q", 10), subject: "  " }, kept)).toBeNull();
  });
});

describe("the in-progress line's key findings and progress", () => {
  it("says what the review already knows that changes everything, and since when if an earlier review had it", () => {
    const job = running("r", 30);
    expect(runningAlerts(job)).toEqual([]);
    const now = new Date(2026, 11, 16, 12).getTime();
    const alerts = [
      { kind: "claim" as const, tone: "bad" as const, label: "False claim", text: " A shark swam on the flooded I-95 ", known_since: new Date(2026, 11, 9, 17, 34).toISOString() },
      { kind: "seller" as const, tone: "bad" as const, label: "Likely scam seller", text: "Luxe Outlet" },
      { kind: "claim" as const, tone: "good" as const, label: "Confirmed claim", text: "The storm hit Florida", known_since: new Date(2025, 10, 2).toISOString() },
      { kind: "media" as const, tone: "bad" as const, label: "Manipulated picture", text: "Flood photo" },
      { kind: "site" as const, tone: "bad" as const, label: "New website", text: " " },
    ];
    expect(runningAlerts({ ...job, alerts }, now)).toEqual([
      { tone: "bad", label: "False claim", text: "A shark swam on the flooded I-95", since: "known since Dec 9" },
      { tone: "bad", label: "Likely scam seller", text: "Luxe Outlet", since: "" },
      { tone: "good", label: "Confirmed claim", text: "The storm hit Florida", since: "known since Nov 2, 2025" },
    ]);
    expect(progressLine([{ ...job, alerts }])?.alerts).toHaveLength(3);
  });

  it("shows the newest key finding as it's written, the verdict's headline before any, and nothing before that", () => {
    const job = running("r", 30);
    expect(runningFinding(job)).toBeNull();
    const verdict = { rating: "untrustworthy", trust_score: 12, headline: " Copycat store selling fake bags " };
    expect(runningFinding({ ...job, verdict })).toEqual({ label: "", text: "Copycat store selling fake bags" });
    const findings = [
      { label: "Domain & owner", text: "Registered three weeks ago" },
      { label: " Reviews ", text: "None anywhere " },
      { label: "Prices", text: "  " },
    ];
    expect(runningFinding({ ...job, verdict, findings })).toEqual({ label: "Reviews", text: "None anywhere" });
    expect(progressLine([{ ...job, verdict, findings }])?.finding).toEqual({ label: "Reviews", text: "None anywhere" });
  });

  it("lists the key findings so far for its three lines, the newest first", () => {
    const job = running("r", 30);
    expect(runningFindings(job)).toEqual([]);
    const verdict = { rating: "untrustworthy", trust_score: 12, headline: "Copycat store selling fake bags" };
    // Before any key finding, just the verdict's headline.
    expect(runningFindings({ ...job, verdict })).toEqual([{ label: "", text: "Copycat store selling fake bags" }]);
    const findings = [
      { label: "Domain & owner", text: "Registered three weeks ago" },
      { label: "Reviews", text: "None anywhere" },
      { label: "Prices", text: "90% off everything" },
      { label: "Payment", text: "Bank transfer only" },
      { label: "Photos", text: " " },
    ];
    const shown = runningFindings({ ...job, verdict, findings });
    expect(shown).toHaveLength(SHOWN_FINDINGS);
    expect(shown.map((f) => f.label)).toEqual(["Payment", "Prices", "Reviews"]);
    expect(progressLine([{ ...job, verdict, findings }])?.findings).toEqual(shown);
  });

  it("says how long the newest has run and what it's doing", () => {
    const search = { type: "search" as const, query: "shark flooded highway" };
    const line = progressLine([running("old", 200), running("new", 24, search)])!;
    expect(line.step).toBe("Searched: “shark flooded highway”");
    expect(progressStatus(line, now)).toBe("24s · Searched: “shark flooded highway”");
    expect(progressStatus(progressLine([running("r", 65)])!, now)).toBe("1:05 · Getting the review");
  });
});

describe("a review on HQ's in-progress line finishing", () => {
  it("moves into the list only when it finished with a report of its own", () => {
    const before = progressLine([running("a", 30), running("b", 10)]);
    expect(justFinished(before, [running("a", 31), running("b", 11)])).toBeNull();
    expect(justFinished(before, [running("a", 31), done("b", 0, { report_id: "b", rating: "mixed", trust_score: 55 })])).toBe("b");
    // Reviewed before (no new row) or failed: nothing moves.
    expect(justFinished(before, [{ ...done("a", 0, { report_id: "old", matched: true }), status: "matched" }, running("b", 11)])).toBeNull();
    expect(justFinished(before, [{ ...done("a", 0, null), status: "error" }, running("b", 11)])).toBeNull();
    // Not on the line before: nothing to move.
    expect(justFinished(null, [done("c", 0, { report_id: "c" })])).toBeNull();
    expect(justFinished(before, [done("c", 0, { report_id: "c" })])).toBeNull();
  });
});

describe("reviews whose end was on screen", () => {
  const finished = done("f", 5, { report_id: "f", rating: "mixed", trust_score: 55 });
  const matched: ActiveJob = { ...done("m", 5, { report_id: "earlier", matched: true }), status: "matched" };

  it("are dismissed, so the banner doesn't announce them again on other screens", () => {
    expect(seenFinished([finished, matched, running("r", 5)], new Set(["f", "r"]), new Set())).toEqual(["f"]);
    // A review reviewed before shows the earlier review's page.
    expect(seenFinished([matched], new Set(["earlier"]), new Set())).toEqual(["m"]);
    expect(seenFinished([finished], new Set(), new Set())).toEqual([]);
    expect(seenFinished([finished], new Set(["f"]), new Set(["f"]))).toEqual([]);
    // Once dismissed, the banner leaves it out.
    expect(bannerFor([finished], { ...opts, viewing: "other", dismissed: new Set(["f"]) })).toEqual({ kind: "none" });
    expect(bannerFor([finished], { ...opts, viewing: "other" })).toMatchObject({ kind: "done", jobId: "f" });
  });
});
