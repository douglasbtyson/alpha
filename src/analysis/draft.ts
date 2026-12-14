/**
 * Pulls the verdict and summary out of the report while Claude is still
 * writing it, from the raw JSON fragments streamed so far. Deliberately not a
 * general JSON parser: it looks for a few known fields, accepts a string that
 * is still being written, and never throws on malformed or partial input.
 */

import { boxFromDraft, type PortraitBox } from "./portrait.js";
import { withTrueStoryFloor } from "./schema.js";
import { lessViral, onlyAboutBeingAnAd, titleWithoutViral, withoutDevice } from "./wording.js";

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
  /** The verdict in a few words ("Likely scam store"), once it's written. */
  tag?: string;
  /** The key issues written so far (the last may still be being written), for the growing screen. */
  key_issues?: DraftIssue[];
  /** What people say, once its text has started. */
  reviews?: DraftReviews;
  /** Where the review's subject is in the picture, once the report has said (for the portrait shown while it runs). */
  portrait?: PortraitBox;
  /**
   * The verdict is written in full: its rating, score and headline won't change (unless the report
   * is rejected and written again). The iPhone gets the verdict notification at this point, before
   * the rest of the report is written.
   */
  settled: boolean;
}

/** A key issue as far as it's written: its signal is "" until it arrives. */
export interface DraftIssue {
  label: string;
  text: string;
  signal: string;
  source_url: string;
}

/** What people say, as far as it's written. */
export interface DraftReviews {
  kind: string;
  source: string;
  rating: string;
  count: string;
  tone: string;
  text: string;
  source_url: string;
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

/**
 * Where `"key": [ {...}, {...} ]`'s objects are, the last one perhaps unfinished. Skips strings, so
 * a brace or bracket inside one doesn't end anything.
 */
function objectsIn(buf: string, key: string): { from: number; to: number }[] {
  const m = new RegExp(`"${key}"\\s*:\\s*\\[`).exec(buf);
  if (!m) return [];
  const out: { from: number; to: number }[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  for (let i = m.index + m[0].length; i < buf.length; i++) {
    const ch = buf[i]!;
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") {
      if (depth === 0) start = i;
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0 && start !== -1) {
        out.push({ from: start, to: i });
        start = -1;
      }
    } else if (ch === "]" && depth === 0) return out;
  }
  if (start !== -1) out.push({ from: start, to: buf.length });
  return out;
}

/** Where `"key": {...}` is, to its end or to the end of what has arrived. */
function objectAt(buf: string, key: string): { from: number; to: number } | null {
  const m = new RegExp(`"${key}"\\s*:\\s*\\{`).exec(buf);
  if (!m) return null;
  let depth = 0;
  let inString = false;
  for (let i = m.index + m[0].length - 1; i < buf.length; i++) {
    const ch = buf[i]!;
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return { from: m.index, to: i };
  }
  return { from: m.index, to: buf.length };
}

/** A finished field's value, or "" (a field still being written could change). */
const done = (f: { value: string; complete: boolean } | null) => (f?.complete ? f.value : "");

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
  let tag = "";
  if (scope) {
    tag = done(stringField(buf, "tag", scope.from, scope.to)).trim();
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
  const named = subject?.complete ? titleWithoutViral(withoutDevice(subject.value)) : "";
  const issues: DraftIssue[] = objectsIn(buf, "key_issues")
    .map(({ from, to }) => {
      const label = stringField(buf, "label", from, to)?.value ?? "";
      const text = stringField(buf, "text", from, to);
      return {
        label,
        text: text?.value ?? "",
        signal: done(stringField(buf, "signal", from, to)),
        source_url: done(stringField(buf, "source_url", from, to)),
        // Like the finished report, a key issue that only says it's an ad is left out, once it's written.
        onlyAd: Boolean(text?.complete) && onlyAboutBeingAnAd(label, text?.value ?? ""),
      };
    })
    .filter((k) => k.text.trim() && !k.onlyAd)
    .map(({ onlyAd: _, ...k }) => k);
  const at = objectAt(buf, "reviews");
  const reviewText = at ? (stringField(buf, "text", at.from, at.to)?.value ?? "") : "";
  const reviews: DraftReviews | null =
    at && reviewText.trim()
      ? {
          kind: done(stringField(buf, "kind", at.from, at.to)),
          source: done(stringField(buf, "source", at.from, at.to)),
          rating: done(stringField(buf, "rating", at.from, at.to)),
          count: done(stringField(buf, "count", at.from, at.to)),
          tone: done(stringField(buf, "tone", at.from, at.to)),
          text: reviewText,
          source_url: done(stringField(buf, "source_url", at.from, at.to)),
        }
      : null;
  const portrait = boxFromDraft(buf);
  if (rating === null && trust === null && !headline && !summary && !explanation && !synopsis && !subject?.complete) return null;
  // The verdict object has closed, so everything in it is final.
  const settled = vEnd !== -1 && rating !== null && trust !== null && headlineDone && headline.trim() !== "";
  // Like the finished report, the draft avoids calling anything "viral".
  return {
    rating,
    trust_score: trust,
    confidence,
    headline: lessViral(headline),
    summary: lessViral(summary),
    explanation,
    ...(named ? { subject: named } : {}),
    ...(synopsis ? { synopsis: lessViral(synopsis) } : {}),
    ...(tag ? { tag: lessViral(tag) } : {}),
    ...(issues.length ? { key_issues: issues.map((k) => ({ ...k, text: lessViral(k.text) })) } : {}),
    ...(reviews ? { reviews: { ...reviews, text: lessViral(reviews.text) } } : {}),
    ...(portrait ? { portrait } : {}),
    settled,
  };
}
