import { describe, expect, it } from "vitest";
import { keepHead, keepLayout, keepRecord, keptHead, keptLayout, keptRecord, onRecord, prefetchRecord, sameRecord } from "../src/lib/scoopCache";
import type { Client } from "../src/lib/api";
import type { AnalysisRecord } from "../src/lib/types";

const record = (id: string, extra: Record<string, unknown> = {}) => ({ id, created_at: "2026-12-10T22:00:00Z", ...extra }) as unknown as AnalysisRecord;

describe("finished scoops kept while the app is open", () => {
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
  it("know when a scoop fetched again hasn't changed", () => {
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
  it("keep how each scoop's screen was laid out", () => {
    keepLayout("lay", { boxH: 420, parts: { head: 77, inside: 340 } });
    expect(keptLayout("lay")).toEqual({ boxH: 420, parts: { head: 77, inside: 340 } });
    expect(keptLayout("nope")).toBeNull();
  });
});

describe("running scoops' headlines, as their screens last drew them", () => {
  it("are found by the scoop's id, the latest one kept", () => {
    keepHead("job-9", { subject: "Getting the scoop…" });
    keepHead("job-9", { subject: "Coofandy Knit Shirt Ad" });
    expect(keptHead<{ subject: string }>("job-9")?.subject).toBe("Coofandy Knit Shirt Ad");
    expect(keptHead("nope")).toBeNull();
    expect(keptHead(null)).toBeNull();
  });
  it("keep only the most recent few", () => {
    for (let i = 0; i < 40; i++) keepHead(`head-${i}`, { i });
    expect(keptHead("head-0")).toBeNull();
    expect(keptHead<{ i: number }>("head-39")?.i).toBe(39);
  });
});
