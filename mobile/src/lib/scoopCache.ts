/**
 * Finished reviews already fetched while the app is open, so a review's screen opens at once when it
 * has been seen before (and checks the server for changes behind it), and so HQ can draw a
 * review's screen, whole, during the move to it (lib/travel.ts). Tapping a row starts fetching its
 * review, so it is usually here before the screens change over. Also how each review's screen was laid
 * out (its title's and briefing's measured heights), so a drawing of it is right from its first frame.
 * No React Native imports, so it is unit-tested.
 */
import type { Client } from "./api";
import { UNNAMED_TITLE } from "./title";
import type { AnalysisRecord } from "./types";

/** The most finished reviews kept. */
const KEEP = 24;

/**
 * Whether what the server sent is a finished review. For a review still being written, it answers
 * `{ "status": "running" }` instead (HTTP 202): kept as if it were the review, that made tapping My
 * HQ's in-progress line crash the app (December 2026), as drawing the review found no report in it.
 */
export function isRecord(x: unknown): x is AnalysisRecord {
  if (!x || typeof x !== "object") return false;
  const r = x as { id?: unknown; report?: unknown };
  return typeof r.id === "string" && Boolean(r.id) && typeof r.report === "object" && r.report !== null && typeof (r.report as { verdict?: unknown }).verdict === "object";
}

/** How a review's screen was laid out: its subject screen's height, and its title's and briefing's own heights. */
export interface TreeLayout {
  boxH: number;
  parts: { head: number; inside: number } | null;
}

const records = new Map<string, AnalysisRecord>();
const layouts = new Map<string, TreeLayout>();
const heads = new Map<string, unknown>();
const fetching = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();

/** Keeps a finished review (under the id it was opened by, and its own); anything else is left out. */
export function keepRecord(id: string, record: AnalysisRecord): void {
  if (!isRecord(record)) return;
  for (const key of new Set([id, record.id])) {
    records.delete(key);
    records.set(key, record);
  }
  while (records.size > KEEP) {
    const oldest = records.keys().next().value;
    if (oldest === undefined) break;
    records.delete(oldest);
  }
  for (const l of listeners) l();
}

/** A finished review fetched earlier, if it's still kept. */
export function keptRecord(id: string | null | undefined): AnalysisRecord | null {
  return id ? (records.get(id) ?? null) : null;
}

/** Hears whenever a review is kept. Returns a function that stops listening. */
export function onRecord(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Starts fetching a finished review, unless it's kept or already on its way. Problems are ignored: its screen fetches it again. */
export function prefetchRecord(client: Client | null, id: string): void {
  if (!client || records.has(id) || fetching.has(id)) return;
  const job = client
    .report(id)
    .then((record) => keepRecord(id, record))
    .catch(() => {})
    .finally(() => fetching.delete(id));
  fetching.set(id, job);
}

/** Notes how a review's screen was laid out. */
export function keepLayout(id: string, layout: TreeLayout): void {
  layouts.set(id, layout);
  if (layouts.size > KEEP * 2) {
    const oldest = layouts.keys().next().value;
    if (oldest !== undefined) layouts.delete(oldest);
  }
}

export function keptLayout(id: string | null | undefined): TreeLayout | null {
  return id ? (layouts.get(id) ?? null) : null;
}

/**
 * Notes a running review's headline as its own screen last drew it (its title, once the report names
 * it), so HQ can draw it the same way while the view moves to it from the in-progress line.
 */
export function keepHead<T>(id: string, head: T): void {
  heads.delete(id);
  heads.set(id, head);
  if (heads.size > KEEP) {
    const oldest = heads.keys().next().value;
    if (oldest !== undefined) heads.delete(oldest);
  }
}

export function keptHead<T>(id: string | null | undefined): T | null {
  return id ? ((heads.get(id) as T | undefined) ?? null) : null;
}

/** A running review's title as its own screen last drew it, once its report named what it's about (else null). */
export function keptTitle(id: string | null | undefined): string | null {
  const subject = keptHead<{ subject?: unknown }>(id)?.subject;
  return typeof subject === "string" && subject.trim() && subject !== UNNAMED_TITLE ? subject : null;
}

/** Whether two copies of a review say the same thing (a review fetched again usually hasn't changed). */
export function sameRecord(a: AnalysisRecord, b: AnalysisRecord): boolean {
  if (a === b) return true;
  if (a.id !== b.id) return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}
