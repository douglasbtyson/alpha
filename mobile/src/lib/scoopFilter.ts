/**
 * My HQ's search box (the owner asked for it in December 2026). What's typed is kept while the app
 * is open. Which scoops are listed is by section now, Posts, My HQ or Products (lib/sections.ts):
 * the Posts, Products and Score 70+ checkboxes that were here went in December 2026, when the owner
 * asked to remove them.
 */
import { rowTime } from "./labels";
import { auditTitle } from "./title";
import type { RecordSummary } from "./types";

let keptText = "";
/** What was last typed in My HQ's search box while the app has been open. */
export function keptSearch(): string {
  return keptText;
}
export function keepSearch(text: string): void {
  keptText = text;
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
