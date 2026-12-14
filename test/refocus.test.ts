import { describe, expect, it } from "vitest";
import { SAMPLE_NEWS_REPORT, SAMPLE_VENDOR_REPORT } from "../src/analysis/demo.js";
import { buildUserContent, type PreparedEvidence } from "../src/analysis/evidence.js";
import { refocusInstruction } from "../src/analysis/prompts.js";
import { cleanFocus, refocusInput } from "../src/server/refocus.js";
import type { AnalysisRecord } from "../src/server/store.js";

const record = (input: Partial<AnalysisRecord["input"]>, report = SAMPLE_VENDOR_REPORT): Pick<AnalysisRecord, "id" | "input" | "report"> => ({
  id: "abc12345",
  report: { ...report, sources: [] },
  input: { source: "shortcut", focus: [], web_research: true, mode: "quick", text_excerpt: "", urls: [], page: null, thumbnails: [], notes: [], ...input },
});

describe("Refocus", () => {
  it("tidies what the reader chose or wrote", () => {
    expect(cleanFocus('  The "shoe" ad\nbelow   the post ')).toBe("The 'shoe' ad below the post");
    expect(cleanFocus(42)).toBe("");
    expect(cleanFocus("   ")).toBe("");
    expect(cleanFocus("x".repeat(500))).toHaveLength(200);
  });

  it("reviews the kept screenshot again, as a fresh review from the app, in the same mode", () => {
    const original = { buffer: Buffer.from("jpeg"), mimeType: "image/jpeg" };
    const input = refocusInput(record({}), original, "The Handbag Itself")!;
    expect(input.files).toEqual([{ name: "refocus-abc12345.jpg", mimeType: "image/jpeg", buffer: original.buffer }]);
    expect(input).toMatchObject({ source: "app", mode: "quick", webResearch: true, refocus: { focus: "The Handbag Itself", previous: SAMPLE_VENDOR_REPORT.content.subject, from: "abc12345" } });
  });

  it("uses the links and text when there was no picture, and gives up when nothing was kept", () => {
    const text = refocusInput(record({ text_excerpt: "Shark on the highway!", urls: ["https://x.example/post"], mode: undefined }, SAMPLE_NEWS_REPORT), null, "The Account")!;
    expect(text).toMatchObject({ files: [], text: "Shark on the highway!", urls: ["https://x.example/post"], mode: "thorough" });
    expect(refocusInput(record({}), null, "The Account")).toBeNull();
  });

  it("tells Claude what the review should be about now, and what it was about before", () => {
    const line = refocusInstruction({ focus: "The Handbag Itself", previous: "Luxe Bags Outlet Sale" });
    expect(line).toContain('"Luxe Bags Outlet Sale"');
    expect(line).toContain('"The Handbag Itself"');
    const ev = { images: [], remoteImages: [], signals: [], domains: [], text: "A bag", urls: [], page: null, notes: [], thumbnails: [], fingerprints: [], matchable: true } as unknown as PreparedEvidence;
    const opts = { focus: [], webResearch: true, zoomAvailable: false, source: "app", today: "2026-12-10" };
    const header = (o: Parameters<typeof buildUserContent>[1]) => (buildUserContent(ev, o)[0] as { text: string }).text;
    expect(header({ ...opts, refocus: { focus: "The Handbag Itself", previous: "Luxe Bags Outlet Sale" } })).toContain("Refocused review.");
    expect(header(opts)).not.toContain("Refocused");
  });
});
