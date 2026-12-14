/**
 * Refocus (the owner asked for it in December 2026): on a post or product review, Ask AI
 * has a "Correct the focus of this review" button. It offers 1–3 other things the material might
 * have been meant to be about (the report's `other_foci`, or for older reports a few built from the
 * rest of it), and a field to write the right focus; troonooz then reviews the same screenshot again
 * about that, as a new review (`POST /api/reports/:id/refocus`), and the new review opens. No React
 * Native imports, so it is unit-tested.
 */
import type { Report } from "./types";

/** The most other focuses offered, and the longest focus that can be written. */
export const MAX_FOCI = 3;
export const MAX_FOCUS = 200;

/** Kinds of material that sell something (as `sellsSomething` in tree.ts, which imports this file). */
const SELLING = new Set(["advertisement", "marketplace_listing", "online_store"]);
const sellsSomething = (r: Report) => Boolean(r.vendor || r.product) || SELLING.has(r.content.type);

const one = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Whether a review can be refocused: posts and products, not one with nothing to verify. */
export function canRefocus(r: Pick<Report, "verdict">): boolean {
  return r.verdict.rating !== "nothing_to_check";
}

/**
 * The other focuses Refocus offers: the report's own, or (for reports made before them) a few
 * built from the rest of it: the product, the seller, or the picture for something sold; another
 * claim, the picture, or the account for a post. Never what the review is already about.
 */
export function fociOf(r: Report): string[] {
  const own = (r.other_foci ?? []).map(one).filter(Boolean);
  const built: string[] = [];
  if (!own.length) {
    const picture = one(r.media?.items[0]?.label);
    if (sellsSomething(r)) {
      if (one(r.product?.name)) built.push(`The product: ${one(r.product?.name)}`);
      if (one(r.vendor?.name)) built.push(`The seller: ${one(r.vendor?.name)}`);
      if (picture) built.push(`The picture: ${picture}`);
    } else {
      const claim = one(r.news?.claims[1]?.claim);
      if (claim) built.push(`The claim: ${claim}`);
      if (picture) built.push(`The picture: ${picture}`);
      if (one(r.content.author)) built.push(`The account: ${one(r.content.author)}`);
    }
  }
  const seen = new Set([key(r.content.subject ?? "")]);
  const out: string[] = [];
  for (const f of [...own, ...built]) {
    const k = key(f);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(f.slice(0, MAX_FOCUS));
  }
  return out.slice(0, MAX_FOCI);
}

/** What to refocus on: what was written, else the focus chosen. */
export function chosenFocus(chosen: string | null, written: string): string {
  return one(written).slice(0, MAX_FOCUS) || one(chosen);
}

/** What to say when the review couldn't be refocused. */
export function refocusProblem(err: unknown): string {
  const status = (err as { status?: unknown } | null)?.status;
  const message = err instanceof Error ? err.message.trim() : "";
  // A troonooz server from before Refocus doesn't know the route.
  if (status === 404 && /unknown api route/i.test(message)) {
    return "Refocus needs the latest troonooz on your server. It updates itself, usually within 20 minutes; try again soon.";
  }
  return message || "Couldn't refocus the review just now. Try again in a minute.";
}
