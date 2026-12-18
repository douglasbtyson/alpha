import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SAMPLE_NEWS_REPORT } from "../src/analysis/demo.js";
import { CLEANUP_REPORT, CLEANUP_REQUEST, cleanupReport, runCleanup, watchCleanup, type ContentCheck } from "../src/server/cleanup.js";
import { Portraits } from "../src/server/portraits.js";
import { ReportStore, type AnalysisRecord } from "../src/server/store.js";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

async function storeWith(titles: Record<string, { title: string; rating?: string }>) {
  const dir = await mkdtemp(join(tmpdir(), "troonooz-cleanup-"));
  const store = new ReportStore(dir);
  await store.init();
  for (const [id, { title, rating }] of Object.entries(titles)) {
    const report = structuredClone(SAMPLE_NEWS_REPORT) as AnalysisRecord["report"];
    report.content.subject = title;
    if (rating) report.verdict.rating = rating as typeof report.verdict.rating;
    const rec = {
      id,
      created_at: "2026-12-10T10:00:00.000Z",
      completed_at: "2026-12-10T10:00:20.000Z",
      duration_ms: 20000,
      demo: true,
      model: "demo",
      input: { source: "upload", mode: "quick", urls: [], text: "", page: null, thumbnails: [{ id: "img1", label: "Screenshot", kind: "image", dataUrl: `data:image/png;base64,${PNG.toString("base64")}`, url: null }] },
      report,
    } as unknown as AnalysisRecord;
    await store.save(rec);
    await store.saveOriginal(id, { mimeType: "image/png", buffer: PNG });
    await store.savePortrait(id, PNG);
  }
  return { dir, store };
}

const byTitle: ContentCheck = async (rec) => {
  const t = rec.report.content.subject.toLowerCase();
  if (t.includes("declined")) return "declined";
  if (t.includes("broken")) return "failed";
  return { nudity: t.includes("nude"), graphic: t.includes("gore"), illegal: t.includes("illegal"), note: "" };
};

describe("the owner's cleanup", () => {
  it("deletes gray reviews, the pictures of flagged ones, and illegal ones whole", async () => {
    const { store } = await storeWith({
      grayreview1: { title: "Home Screen", rating: "nothing_to_check" },
      finereview1: { title: "Shark on Flooded I-95" },
      nudereview1: { title: "Nude Beach Post" },
      gorereview1: { title: "Gore Crash Photo" },
      illegalrev1: { title: "Illegal Cards for Sale" },
      declinedrv1: { title: "Declined One" },
      brokenrevw1: { title: "Broken One" },
    });
    const r = await runCleanup({ store, check: byTitle });
    expect(r.gray.map((l) => l.id)).toEqual(["grayreview1"]);
    expect(r.flagged.map((l) => l.id).sort()).toEqual(["gorereview1", "nudereview1"]);
    expect(r.illegal.map((l) => l.id)).toEqual(["illegalrev1"]);
    expect(r.declined.map((l) => l.id)).toEqual(["declinedrv1"]);
    expect(r.unchecked.map((l) => l.id)).toEqual(["brokenrevw1"]);

    expect(await store.get("grayreview1")).toBeNull();
    expect(await store.get("illegalrev1")).toBeNull();
    expect(await store.original("illegalrev1")).toBeNull();

    for (const id of ["nudereview1", "gorereview1", "declinedrv1"]) {
      const rec = await store.get(id);
      expect(rec?.pictures_removed).toBe(true);
      expect(rec?.input.thumbnails.every((t) => !t.dataUrl)).toBe(true);
      expect(await store.original(id)).toBeNull();
      expect(await store.portrait(id)).toBeNull();
      expect(store.summary(id)?.thumbnail).toBeNull();
      // No portrait is made again for it.
      expect(await new Portraits(store, null, () => {}).get(id)).toBeNull();
    }
    for (const id of ["finereview1", "brokenrevw1"]) {
      expect(await store.original(id)).not.toBeNull();
      expect((await store.get(id))?.pictures_removed).toBeUndefined();
    }

    const text = cleanupReport(r, new Date("2026-12-18T20:00:00Z"));
    expect(text).toContain("Gray reviews (nothing to verify), deleted: 1");
    expect(text).toContain("Nude Beach Post  (nudity)");
    expect(text).toContain("Illegal Cards for Sale  (illegal content)");

    // A second run has nothing left to do for those already handled.
    const again = await runCleanup({ store, check: byTitle });
    expect(again.gray).toEqual([]);
    expect(again.flagged).toEqual([]);
  });

  it("changes nothing on a dry run", async () => {
    const { store } = await storeWith({ grayreview1: { title: "Home Screen", rating: "nothing_to_check" }, nudereview1: { title: "Nude Beach Post" } });
    const r = await runCleanup({ store, check: byTitle, dryRun: true });
    expect(r.gray.length).toBe(1);
    expect(r.flagged.length).toBe(1);
    expect(await store.get("grayreview1")).not.toBeNull();
    expect(await store.original("nudereview1")).not.toBeNull();
    expect(cleanupReport(r, new Date(), true)).toContain("dry run");
  });

  it("runs when the request file is there, writes the report and takes the request away", async () => {
    const { dir, store } = await storeWith({ grayreview1: { title: "Home Screen", rating: "nothing_to_check" } });
    await writeFile(join(dir, CLEANUP_REQUEST), "");
    const timer = watchCleanup(dir, (dryRun) => runCleanup({ store, check: byTitle, dryRun }), () => {}, 20);
    for (let i = 0; i < 100 && existsSync(join(dir, CLEANUP_REQUEST)); i++) await new Promise((r) => setTimeout(r, 20));
    clearInterval(timer);
    expect(existsSync(join(dir, CLEANUP_REQUEST))).toBe(false);
    expect(await readFile(join(dir, CLEANUP_REPORT), "utf8")).toContain("deleted: 1");
    expect(await store.get("grayreview1")).toBeNull();
  });
});
