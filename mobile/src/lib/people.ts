/**
 * The words of Settings' People card: who uses your troonooz (you, and the people you share your
 * computer with through Tailscale, each with their own reviews) and how much.
 */
import { timeAgo } from "./labels";
import type { ScoopCounts, SharedPerson } from "./types";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "Last 30 days: 3 quick reviews, 1 thorough review", or "No reviews in the last 30 days". */
export function usageText(c: ScoopCounts): string {
  const { quick, thorough } = c.last_30_days;
  if (quick + thorough === 0) return "No reviews in the last 30 days";
  const parts = [quick ? plural(quick, "quick review") : "", thorough ? plural(thorough, "thorough review") : ""].filter(Boolean);
  return `Last 30 days: ${parts.join(", ")}`;
}

/** Their name, else their Tailscale account; someone who joined with an invite the owner didn't name has neither. */
export function personTitle(p: Pick<SharedPerson, "name" | "login">): string {
  return p.name.trim() || p.login || "Someone you invited";
}

/** "sam@example.com · last used 2 days ago" (the account only when it isn't already the title). */
export function personDetail(p: SharedPerson, now = Date.now()): string {
  const seen = timeAgo(p.last_seen, now);
  return [personTitle(p) === p.login ? "" : p.login, seen ? `last used ${seen}` : ""].filter(Boolean).join(" · ");
}
