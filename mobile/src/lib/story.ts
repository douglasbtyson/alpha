/**
 * A story on HQ's Trending feed, opened (the owner asked for this in December 2026): tapping a
 * story expands its glass screen across the page, which gives 2-4 bullets on what the post or
 * article says and then, at the bottom of the screen, the headlines contrasting sources used for
 * the same story, each a link to its page (`StoryScreen` in components/StoryScreen.tsx; your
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
  behind: 0.14,
  behindScale: 0.94,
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

/** Where the open screen sits on a page `w` by `h` points. */
export function openRect(w: number, h: number): Rect {
  return { x: STORY.inset, y: STORY.inset / 2, w: Math.max(1, w - 2 * STORY.inset), h: Math.max(1, h - STORY.inset / 2 - STORY.bottom) };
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
  if (err.status === 404) return "This story isn't on your Trending feed anymore. Swipe up or down on HQ and hold to look again.";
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
