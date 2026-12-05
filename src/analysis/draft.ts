/**
 * Pulls the verdict and summary out of the report while Claude is still
 * writing it, from the raw JSON fragments streamed so far. Deliberately not a
 * general JSON parser: it looks for a few known fields, accepts a string that
 * is still being written, and never throws on malformed or partial input.
 */

import { withTrueStoryFloor } from "./schema.js";
import { withoutDevice } from "./wording.js";

export interface ReportDraft {
  rating: string | null;
  trust_score: number | null;
  confidence: string | null;
  headline: string;
  summary: string;
  /** The simple background explanation (background.simple). */
  explanation: string;
  /** What was checked, in a few words (content.subject), once it's written. */
  subject?: string;
  /** The brief high-level synopsis, once it has started (reports from December 2026 on). */
  synopsis?: string;
  /**
   * The verdict is written in full: its rating, score and headline won't change (unless the report
   * is rejected and written again). The iPhone gets the verdict notification at this point, before
   * the rest of the report is written.
   */
  settled: boolean;
}

const ESCAPES: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f" };

/** The value of `"key": "..."` after `from`, even if its closing quote hasn't arrived yet. */
function stringField(buf: string, key: string, from = 0, to = buf.length): { value: string; complete: boolean } | null {
  const re = new RegExp(`"${key}"\\s*:\\s*"`, "g");
  re.lastIndex = from;
  const m = re.exec(buf);
  if (!m || m.index >= to) return null;
  let i = m.index + m[0].length;
  let out = "";
  while (i < buf.length) {
    const ch = buf[i]!;
    if (ch === '"') return { value: out, complete: true };
    if (ch === "\\") {
      const next = buf[i + 1];
      if (next === undefined) break;
      if (next === "u") {
        const hex = buf.slice(i + 2, i + 6);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) break;
        out += String.fromCharCode(Number.parseInt(hex, 16));
        i += 6;
        continue;
      }
      out += ESCAPES[next] ?? next;
      i += 2;
      continue;
    }
    out += ch;
    i++;
  }
  return { value: out, complete: false };
}

export function extractDraft(buf: string): ReportDraft | null {
  const v = buf.indexOf('"verdict"');
  // The verdict object has no nested objects, so its first closing brace ends it.
  const vEnd = v === -1 ? -1 : buf.indexOf("}", v);
  const scope = v === -1 ? null : { from: v, to: vEnd === -1 ? buf.length : vEnd };

  let rating: string | null = null;
  let confidence: string | null = null;
  let headline = "";
  let headlineDone = false;
  let trust: number | null = null;
  if (scope) {
    const r = stringField(buf, "rating", scope.from, scope.to);
    if (r?.complete) rating = r.value;
    const c = stringField(buf, "confidence", scope.from, scope.to);
    if (c?.complete) confidence = c.value;
    const h = stringField(buf, "headline", scope.from, scope.to);
    headline = h?.value ?? "";
    headlineDone = Boolean(h?.complete);
    // Only a number followed by a delimiter is complete ("8" might still become "85").
    const t = /"trust_score"\s*:\s*(-?\d+(?:\.\d+)?)\s*[,}]/.exec(buf.slice(scope.from, vEnd === -1 ? buf.length : vEnd + 1));
    if (t) trust = Math.max(0, Math.min(100, Math.round(Number(t[1]))));
    // A true story with the wrong date scores at least 50 (it comes first in the verdict).
    if (/"true_story_wrong_date"\s*:\s*true\b/.test(buf.slice(scope.from, scope.to)) && rating !== null && trust !== null) {
      const floored = withTrueStoryFloor(rating, trust, true);
      rating = floored.rating;
      trust = floored.score;
    }
  }
  const summary = stringField(buf, "summary")?.value ?? "";
  const explanation = stringField(buf, "simple")?.value ?? "";
  const synopsis = stringField(buf, "synopsis")?.value ?? "";
  const subject = stringField(buf, "subject");
  const named = subject?.complete ? withoutDevice(subject.value) : "";
  if (rating === null && trust === null && !headline && !summary && !explanation && !synopsis && !subject?.complete) return null;
  // The verdict object has closed, so everything in it is final.
  const settled = vEnd !== -1 && rating !== null && trust !== null && headlineDone && headline.trim() !== "";
  return { rating, trust_score: trust, confidence, headline, summary, explanation, ...(named ? { subject: named } : {}), ...(synopsis ? { synopsis } : {}), settled };
}
