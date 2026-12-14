import { describe, expect, it } from "vitest";
import { isRecord, keepHead, keepLayout, keepRecord, keptHead, keptLayout, keptRecord, keptTitle, onRecord, prefetchRecord, sameRecord } from "../src/lib/scoopCache";
import type { Client } from "../src/lib/api";
import { UNNAMED_TITLE } from "../src/lib/title";
import type { AnalysisRecord } from "../src/lib/types";

const record = (id: string, extra: Record<string, unknown> = {}) =>
  ({ id, created_at: "2026-12-10T22:00:00Z", report: { verdict: { rating: "mixed", trust_score: 55 } }, ...extra }) as unknown as AnalysisRecord;

describe("finished reviews kept while the app is open", () => {
  it("are found by the id they were opened by and their own", () => {
    const r = record("rep-1");
    keepRecord("job-1", r);
    expect(keptRecord("job-1")).toBe(r);
    expect(keptRecord("rep-1")).toBe(r);
    expect(keptRecord("nope")).toBeNull();
    expect(keptRecord(null)).toBeNull();
  });
  it("tell whoever is listening when one is kept", () => {
    let heard = 0;
    const stop = onRecord(() => heard++);
    keepRecord("x1", record("x1"));
    stop();
    keepRecord("x2", record("x2"));
    expect(heard).toBe(1);
  });
  it("keep only the most recent few", () => {
    for (let i = 0; i < 40; i++) keepRecord(`many-${i}`, record(`many-${i}`));
    expect(keptRecord("many-0")).toBeNull();
    expect(keptRecord("many-39")).not.toBeNull();
  });
  it("know when a review fetched again hasn't changed", () => {
    expect(sameRecord(record("a", { n: 1 }), record("a", { n: 1 }))).toBe(true);
    expect(sameRecord(record("a", { n: 1 }), record("a", { n: 2 }))).toBe(false);
    expect(sameRecord(record("a"), record("b"))).toBe(false);
  });
  it("are fetched ahead once, when a row is tapped", async () => {
    let asked = 0;
    const client = { report: async (id: string) => (asked++, record(id)) } as unknown as Client;
    prefetchRecord(client, "ahead");
    prefetchRecord(client, "ahead");
    await new Promise((r) => setTimeout(r, 0));
    expect(asked).toBe(1);
    expect(keptRecord("ahead")?.id).toBe("ahead");
    prefetchRecord(client, "ahead");
    expect(asked).toBe(1);
    prefetchRecord(null, "other");
    expect(keptRecord("other")).toBeNull();
  });
  it("are only ever finished reviews: what the server sends for one still being written is left out", async () => {
    // The server answers a review still being written with { status: "running" } (HTTP 202). Kept as if
    // it were the review, drawing it crashed the app when HQ's in-progress line was tapped (December 2026).
    expect(isRecord({ status: "running" })).toBe(false);
    expect(isRecord(null)).toBe(false);
    expect(isRecord({ id: "x", report: null })).toBe(false);
    expect(isRecord(record("fine"))).toBe(true);
    keepRecord("still-running", { status: "running" } as unknown as AnalysisRecord);
    expect(keptRecord("still-running")).toBeNull();
    expect(keptRecord(undefined)).toBeNull();
    // Fetched ahead (tapping the line, or a row): kept only once it's a finished review.
    const answers = { report: async () => ({ status: "running" }) } as unknown as Client;
    const refuses = { report: async () => Promise.reject(new Error("still being written")) } as unknown as Client;
    prefetchRecord(answers, "early-1");
    prefetchRecord(refuses, "early-2");
    await new Promise((r) => setTimeout(r, 0));
    expect(keptRecord("early-1")).toBeNull();
    expect(keptRecord("early-2")).toBeNull();
  });
  it("keep how each review's screen was laid out", () => {
    keepLayout("lay", { boxH: 420, parts: { head: 77, inside: 340 } });
    expect(keptLayout("lay")).toEqual({ boxH: 420, parts: { head: 77, inside: 340 } });
    expect(keptLayout("nope")).toBeNull();
  });
});

describe("running reviews' headlines, as their screens last drew them", () => {
  it("are found by the review's id, the latest one kept", () => {
    keepHead("job-9", { subject: "Getting the review…" });
    keepHead("job-9", { subject: "Coofandy Knit Shirt Ad" });
    expect(keptHead<{ subject: string }>("job-9")?.subject).toBe("Coofandy Knit Shirt Ad");
    expect(keptHead("nope")).toBeNull();
    expect(keptHead(null)).toBeNull();
  });
  it("give a running review's title once its report has named it", () => {
    keepHead("job-t", { subject: UNNAMED_TITLE });
    expect(keptTitle("job-t")).toBeNull();
    keepHead("job-t", { subject: "Shark on Flooded I-95" });
    expect(keptTitle("job-t")).toBe("Shark on Flooded I-95");
    expect(keptTitle("nope")).toBeNull();
    expect(keptTitle(null)).toBeNull();
  });
  it("keep only the most recent few", () => {
    for (let i = 0; i < 40; i++) keepHead(`head-${i}`, { i });
    expect(keptHead("head-0")).toBeNull();
    expect(keptHead<{ i: number }>("head-39")?.i).toBe(39);
  });
});
