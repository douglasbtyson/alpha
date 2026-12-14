/**
 * A story on HQ's Trending feed, opened (the owner asked for this in December 2026): tapping a
 * story grows its glass screen out of its row over half the page, which gives 2-4 bullets on what
 * the post or article says and then, only for a story with polarized viewpoints, its Contested
 * headlines: the headlines opposing sources used for the same story, each a link to its page (`StoryScreen` in components/StoryScreen.tsx; your
 * troonooz server looks it up the first time: GET /api/feed/story). Stories already opened are
 * kept while the app is open. No React Native imports, so it is unit-tested.
 */
import type { StoryBrief, StoryHeadline } from "./types";

export const STORY = {
  /** The screen growing out of the story's row, and shrinking back into it (ms). */
  openMs: 420,
  closeMs: 300,
  /** What it holds fades in over the last part of the growing (0-1). */
  fadeFrom: 0.72,
  /** How see-through and how small the list behind it gets. */
  behind: 0.3,
  behindScale: 0.97,
  /** How much of the page's height the open screen takes: half (the owner asked for 50% in December 2026). */
  tall: 0.5,
  /** The room around the open screen (points), and under it for the yellow arrows. */
  inset: 10,
  bottom: 12,
  /** How often it asks again while the story is being looked up (ms), and for how long at most. */
  pollMs: 2000,
  waitMs: 60_000,
  /** A swipe across this far, mostly level, closes it (points). */
  swipe: 56,
};

/** A box on the page (points). */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Where the open screen sits on a page `w` by `h` points: as wide as the page and half as tall,
 * around the row it grew out of (`from`), as far as the page lets it; in the middle without one.
 */
export function openRect(w: number, h: number, from?: Rect): Rect {
  const tall = Math.max(1, Math.round(h * STORY.tall));
  const top = STORY.inset / 2;
  const lowest = Math.max(top, h - STORY.bottom - tall);
  const wanted = from ? from.y + from.h / 2 - tall / 2 : (h - tall) / 2;
  return { x: STORY.inset, y: Math.max(top, Math.min(lowest, wanted)), w: Math.max(1, w - 2 * STORY.inset), h: tall };
}

/** Whether an opened story shows Contested headlines: only when your troonooz server found it has polarized viewpoints, with the headlines to show it. */
export function showsContested(brief: Pick<StoryBrief, "contested" | "headlines"> | null): boolean {
  return Boolean(brief?.contested && brief.headlines.length >= 2);
}

/** The emoji drawn in place of a story's picture when its page has none: the one chosen for it, else one for its kind. */
export function storyIcon(s: { icon?: string | null; kind?: string }): string {
  if (s.icon?.trim()) return s.icon.trim();
  return s.kind === "video" ? "🎬" : s.kind === "social" || s.kind === "forum" ? "💬" : s.kind === "blog" ? "✍️" : "📰";
}

/**
 * How to draw the open screen (laid out at `to`) so it looks like the story's row (`from`): a move
 * and two flat scales about its middle, which the opening eases away to none.
 */
export function growFrom(from: Rect, to: Rect): { x: number; y: number; scaleX: number; scaleY: number } {
  return {
    x: from.x + from.w / 2 - (to.x + to.w / 2),
    y: from.y + from.h / 2 - (to.y + to.h / 2),
    scaleX: Math.max(0.02, from.w / to.w),
    scaleY: Math.max(0.02, from.h / to.h),
  };
}

const kept = new Map<string, StoryBrief>();
/** A story's brief, if it was opened while the app has been open. */
export function keptStory(url: string): StoryBrief | null {
  return kept.get(url) ?? null;
}
export function keepStory(brief: StoryBrief): void {
  kept.set(brief.url, brief);
}

/** What to say when a story can't be opened: a server from before this doesn't know it. */
export function storyProblem(err: { message?: string; status?: number }): string {
  if (/unknown api route/i.test(err.message ?? "")) return "Opening a story needs the newest troonooz server, which updates itself, usually within 20 minutes.";
  if (err.status === 404) return "This story isn't on your Trending feed anymore.";
  return err.message || "troonooz couldn't read this story just now.";
}

/** The small line under another source's headline: who it's from, then how it frames the story ("Fox News · Stresses the cost"). */
export function headlineLine(h: Pick<StoryHeadline, "source" | "site" | "angle">): { source: string; angle: string } {
  return { source: (h.source || h.site).trim(), angle: h.angle.trim() };
}

/** Whether a swipe `dx` across and `dy` down closes the open story. */
export function closesStory(dx: number, dy: number): boolean {
  return Math.abs(dx) >= STORY.swipe && Math.abs(dx) > 2 * Math.abs(dy);
}
