/**
 * Refocus (the owner asked for it in December 2026): the reader says a finished review was about the
 * wrong thing (the post rather than the ad under it, the seller rather than the product), picks one
 * of the other focuses the report offers (`other_foci`) or writes their own, and troonooz reviews the
 * same material again about that. The new review is made from what the server kept of the old one:
 * its screenshot or photo (see ReportStore.original), and any links or text that came with it.
 */
import type { AnalysisInput } from "../analysis/input.js";
import { MAX_FOCUS_TEXT } from "../analysis/schema.js";
import type { AnalysisRecord } from "./store.js";

/** What the reader chose or wrote, tidied: one line, no double quotes (it's quoted to Claude), at most MAX_FOCUS_TEXT characters. */
export function cleanFocus(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/["“”]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_FOCUS_TEXT)
    .trim();
}

/**
 * The material of a finished review, to review again about `focus`: its picture when the server kept
 * it, and its links and text. Null when none of it was kept (a review of a browser tab, say).
 */
export function refocusInput(
  rec: Pick<AnalysisRecord, "id" | "input" | "report">,
  original: { buffer: Buffer; mimeType: string } | null,
  focus: string,
): AnalysisInput | null {
  const files = original ? [{ name: `refocus-${rec.id}.${original.mimeType === "image/png" ? "png" : "jpg"}`, mimeType: original.mimeType, buffer: original.buffer }] : [];
  const urls = rec.input.urls ?? [];
  // Only the start of a long text was kept: enough to review it again when there was no picture.
  const text = rec.input.text_excerpt ?? "";
  if (!files.length && !urls.length && !text.trim()) return null;
  return {
    files,
    frames: [],
    imageUrls: [],
    text,
    urls,
    page: null,
    focus: rec.input.focus ?? [],
    webResearch: rec.input.web_research ?? true,
    // From the app, so the iPhone is notified as the new review runs and when it's done.
    source: "app",
    mode: rec.input.mode ?? "thorough",
    refocus: { focus, previous: rec.report.content.subject ?? "", from: rec.id },
  };
}
