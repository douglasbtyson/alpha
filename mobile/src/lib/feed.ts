/**
 * HQ's Trending feed (the owner asked for it in December 2026, in place of the list of reviews
 * on HQ, which now live under Posts and Products): recent stories from around the web, chosen
 * by your troonooz server from what you've reviewed (GET /api/feed; src/analysis/feed.ts). The feed
 * last loaded is kept while the app is open, so HQ opens with it at once and a review's screen
 * can draw it during the move to HQ. No React Native imports, so it is unit-tested.
 */
import type { FeedAnswer, FeedStory } from "./types";

/** How often HQ asks again while new stories are being found (ms). */
export const FEED_POLL_MS = 3000;

/** The longest the spheres wait for stories being added to the feed (ms). */
export const FEED_ADD_WAIT_MS = 90_000;

/** Whether scrolling past the bottom of the feed adds stories now: there's a feed, it isn't being found, and it isn't full. */
export function canAddStories(feed: FeedAnswer | null): boolean {
  return Boolean(feed && feed.stories.length > 0 && !feed.finding && feed.more !== false);
}

let kept: FeedAnswer | null = null;
/** The feed as last loaded while the app has been open. */
export function keptFeed(): FeedAnswer | null {
  return kept;
}
export function keepFeed(feed: FeedAnswer | null): void {
  kept = feed;
}

/** "5 min ago", "2 hr ago", "3 days ago": how long since the feed was found. */
export function feedAge(foundAt: string | null, now: number): string {
  const at = foundAt ? Date.parse(foundAt) : Number.NaN;
  if (Number.isNaN(at)) return "";
  const min = Math.max(0, Math.round((now - at) / 60_000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} hr ago`;
  const days = Math.round(hr / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

/** The gray line under a story's headline: the interest it was chosen for, who published it, and when ("Storm Hoaxes · AP News · 2 days ago"). */
export function storyLine(s: Pick<FeedStory, "topic" | "source" | "site" | "posted">): string {
  return [s.topic, s.source || s.site, s.posted ?? ""].map((part) => part.trim()).filter(Boolean).join(" · ");
}

/** What HQ says in place of stories when it has none to show. */
export function feedEmpty(feed: FeedAnswer | null, error: string | null): string {
  if (error) return error;
  if (!feed || feed.finding) return "Finding stories for you…";
  return feed.problem ?? "No stories yet. troonooz looks again in a little while.";
}

/** What to say when the feed can't be loaded: a server from before the feed doesn't know it. */
export function feedProblem(err: { message?: string; status?: number; code?: string }): string {
  if (err.status === 404 || /unknown api route/i.test(err.message ?? "")) return "Trending needs the newest troonooz server, which updates itself, usually within 20 minutes. Your reviews are under Posts and Products.";
  return err.message || "troonooz couldn't load Trending.";
}
