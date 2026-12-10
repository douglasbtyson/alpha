/**
 * The filters under Upload Scoop on My HQ (the owner asked for these in December 2026): Products and
 * Posts, both checked to begin with, and Score 70+, unchecked. They're kept while the app is open,
 * and start that way again the next time it opens.
 */
import { rowTime, shownScore } from "./labels";
import { auditTitle } from "./title";
import { scoopKind } from "./tree";
import type { RecordSummary } from "./types";

export interface ScoopFilter {
  /** Product scoops: something sold or promoted (light purple). */
  products: boolean;
  /** Post scoops: posts, articles, and claims (light blue). */
  posts: boolean;
  /** Only scoops whose score, as shown, is 70 or more. */
  high: boolean;
}

export const DEFAULT_FILTER: ScoopFilter = { products: true, posts: true, high: false };

/** The score shown that Score 70+ keeps (as people see it, weighted upward: `shownScore`). */
export const HIGH_SCORE = 70;

let kept: ScoopFilter = DEFAULT_FILTER;
let keptText = "";
/** The filters as last set while the app has been open. */
export function keptFilter(): ScoopFilter {
  return kept;
}
export function keepFilter(f: ScoopFilter): void {
  kept = f;
}
/** What was last typed in My HQ's search box while the app has been open. */
export function keptSearch(): string {
  return keptText;
}
export function keepSearch(text: string): void {
  keptText = text;
}

/**
 * Whether a scoop shows under these filters. Unchecking Products hides product scoops, and
 * unchecking Posts hides post scoops; a scoop with nothing to verify is neither, so it shows only
 * while both are checked. Score 70+ keeps only scoops with a score of 70 or more as shown.
 */
export function passes(s: Pick<RecordSummary, "kind" | "content_type" | "rating" | "trust_score">, f: ScoopFilter): boolean {
  const kind = scoopKind(s);
  if (kind === "products" && !f.products) return false;
  if (kind === "posts" && !f.posts) return false;
  if (kind === "nothing" && !(f.products && f.posts)) return false;
  if (f.high) {
    if (s.rating === "nothing_to_check" || s.rating === "unverifiable") return false;
    if (shownScore(s.trust_score) < HIGH_SCORE) return false;
  }
  return true;
}

/** Lowercase and without accents ("Café" → "cafe"), so a search matches however it's typed. */
export function foldForSearch(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/**
 * Whether a scoop matches what was typed in My HQ's search box (the owner asked for it in December
 * 2026): every word of it is somewhere in the scoop's title, its verdict's headline, the site or app
 * it was seen on, or when it ran as My HQ shows it ("shark", "facebook handbags", "12/09"). Your
 * troonooz server searches the same way (`matchesSearch` in src/server/store.ts), but for the date.
 */
export function matchesSearch(s: Pick<RecordSummary, "subject" | "headline" | "platform" | "created_at" | "content_type">, search: string): boolean {
  const words = foldForSearch(search).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = foldForSearch([auditTitle(s), s.subject ?? "", s.headline, s.platform, rowTime(s.created_at)].join(" "));
  return words.every((w) => text.includes(w));
}

/**
 * The scoops to list while searching: what your troonooz server found (it searches them all) and
 * what's already on the list, newest first, each once, and only those that match here too (a server
 * from before search sends its newest scoops whatever was typed).
 */
export function searchResults<T extends Pick<RecordSummary, "id" | "subject" | "headline" | "platform" | "created_at" | "content_type">>(listed: readonly T[], found: readonly T[] | null, search: string): T[] {
  const byId = new Map<string, T>();
  for (const r of [...(found ?? []), ...listed]) if (!byId.has(r.id)) byId.set(r.id, r);
  return [...byId.values()].filter((r) => matchesSearch(r, search)).sort((a, b) => b.created_at.localeCompare(a.created_at));
}
