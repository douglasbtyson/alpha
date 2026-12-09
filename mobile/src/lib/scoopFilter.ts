/**
 * The filters under Upload Scoop on Home (the owner asked for these in December 2026): Products and
 * Posts, both checked to begin with, and Score 70+, unchecked. They're kept while the app is open,
 * and start that way again the next time it opens.
 */
import { shownScore } from "./labels";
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
/** The filters as last set while the app has been open. */
export function keptFilter(): ScoopFilter {
  return kept;
}
export function keepFilter(f: ScoopFilter): void {
  kept = f;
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
