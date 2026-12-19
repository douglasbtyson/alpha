/**
 * HQ's three sections and the trio of spheres that stands for them (the owner asked for these in
 * December 2026, in place of the Posts, Products and Score 70+ checkboxes): **Posts** on the left
 * (blue), **HQ** in the middle (green) and **Products** on the right (purple), as they sit in the
 * 3D sky, where post reviews are to HQ's left and product reviews to its right. Since mid-December
 * 2026 (the owner asked for both) HQ shows the **Trending** feed, recent stories chosen by what
 * you've reviewed, and the reviews themselves are under Posts and Products; and the spheres are locked
 * at the top of every page, under the title bar (`SectionBar` in components/TopBar.tsx): the one for
 * the section you're on is enlarged with its name above it; tap one, or swipe across them, to change
 * section, from any page. While a review is in progress they grow and shrink one after another. No
 * React Native imports, so it is unit-tested.
 */
import { scoopKind } from "./tree";
import type { RecordSummary } from "./types";

export type Section = "posts" | "hq" | "products";

/** Left to right, as the spheres are lined up. */
export const SECTIONS: readonly Section[] = ["posts", "hq", "products"];

/** Each section's name as shown above its sphere, and as VoiceOver says it. */
export const SECTION_NAME: Record<Section, string> = { posts: "POSTS", hq: "HQ", products: "PRODUCTS" };
export const SECTION_SAID: Record<Section, string> = { posts: "Posts", hq: "HQ", products: "Products" };

let kept: Section = "hq";
const listeners = new Set<() => void>();
/** The section last chosen while the app has been open (HQ to begin with). */
export function keptSection(): Section {
  return kept;
}
/** Chooses a section, from any page: HQ, and the spheres at the top of every page, follow it. */
export function keepSection(s: Section): void {
  if (s === kept) return;
  kept = s;
  for (const tell of [...listeners]) tell();
}
/** Tells `listener` whenever the section changes; returns how to stop. */
export function onSection(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The section a review lives in: Products for something sold or promoted, Posts for everything else (a review with nothing to verify too). */
export function sectionOf(s: Pick<RecordSummary, "kind" | "content_type" | "rating">): Exclude<Section, "hq"> {
  return scoopKind(s) === "products" ? "products" : "posts";
}

/**
 * Whether a review is listed in a section: Posts lists post reviews (posts, articles, claims, and
 * anything with nothing to verify), Products product reviews (something sold or promoted). HQ
 * shows the Trending feed instead of reviews (`showsFeed`), and has no search box.
 */
export function inSection(s: Pick<RecordSummary, "kind" | "content_type" | "rating">, section: Section): boolean {
  return section === "hq" || sectionOf(s) === section;
}

/**
 * Whether a section shows the Trending feed rather than reviews: HQ, always. HQ has no search box
 * (the owner asked to remove it in December 2026): reviews are searched from Posts and Products.
 */
export function showsFeed(section: Section): boolean {
  return section === "hq";
}

/** The section a review's page belongs to, from the word its kind gives it (lib/barWord.ts): Posts for a post review, Products for a product review; null when it isn't known. */
export function sectionForWord(word: string | null): Exclude<Section, "hq"> | null {
  return word === "Media" ? "posts" : word === "Market" ? "products" : null;
}

/** The section `steps` to the right of `from` (to the left when negative), stopping at the ends. */
export function sectionAt(from: Section, steps: number): Section {
  const i = SECTIONS.indexOf(from) + Math.trunc(steps);
  return SECTIONS[Math.max(0, Math.min(SECTIONS.length - 1, i))]!;
}

/** Which way the view moves going from one section to another: 1 to the right, -1 to the left, 0 staying. */
export function sectionWay(from: Section, to: Section): -1 | 0 | 1 {
  return Math.sign(SECTIONS.indexOf(to) - SECTIONS.indexOf(from)) as -1 | 0 | 1;
}

/** What the list says when a section has no reviews. */
export function emptySection(section: Section, any: boolean): string {
  if (!any) return "No reviews yet.";
  return section === "posts" ? "No post reviews yet." : section === "products" ? "No product reviews yet." : "No reviews yet.";
}

// ---- The trio of spheres ----

export const TRIO = {
  /** A sphere's diameter (points), and how much bigger the one for the section you're on is. */
  size: 20,
  chosen: 1.7,
  /** From one sphere's middle to the next. */
  step: 44,
  /** Drawn small (`busy` spots): this much smaller, against the right edge. No longer used at the top of the pages, where the trio stays in the middle. */
  busy: 0.6,
  /** The section's name above its sphere: its line's height, the room between it and the sphere, and how much smaller it is while a review is in progress. */
  nameLine: 16,
  nameGap: 7,
  nameBusy: 0.72,
  /** How far a finger moves before it's a swipe and not a tap (points), and then how much farther for each section it steps. */
  grab: 8,
  swipe: 26,
  /** A flick too short for that still steps one section, if it's this fast (points a millisecond). */
  flick: 0.2,
  /** One round of the three growing and shrinking together, as a wave, while a review is in progress (ms), how much each grows, and how long the wave takes to rise and to settle when a review starts or ends (ms). */
  beatMs: 1500,
  swell: 0.42,
  beatFadeMs: 600,
  /** At rest they float a little, out of step: one rise and fall (ms) and how far (points). */
  floatMs: 4200,
  rise: 2.5,
  /** A tap on the enlarged one jostles them: how far each is knocked (points) and the spring back. */
  push: 7,
  outMs: 90,
  friction: 3.2,
  tension: 150,
  /** Moving between the middle (at rest) and the right (a review in progress), and changing section (ms). */
  moveMs: 640,
  chooseMs: 440,
  /** Points a round is sampled at, for the animation. */
  samples: 30,
} as const;

/** Where the trio is in its block: each sphere's middle, how big it is drawn (`k`), and each name's middle and size. */
export interface TrioSpots {
  k: number;
  /** Each sphere's middle across the block, left to right, and the middle of all three down it. */
  xs: number[];
  y: number;
  /** The names' line: its middle down the block, and how big the words are drawn. */
  nameY: number;
  nameK: number;
}

/** How wide the trio is at its widest (a sphere at either end enlarged), drawn `k` big. */
export function trioWidth(k: number): number {
  return (2 * TRIO.step + TRIO.size * TRIO.chosen) * k;
}

/**
 * The trio in a block `width` by `height`: at rest, in the middle, its name and the enlarged sphere
 * centered together; with a review in progress (`busy`), smaller and against the right edge, leaving
 * the rest of the block for the words.
 */
export function trioSpots(width: number, height: number, busy: boolean): TrioSpots {
  const k = busy ? TRIO.busy : 1;
  const nameK = busy ? TRIO.nameBusy : 1;
  const big = TRIO.size * TRIO.chosen * k;
  const step = TRIO.step * k;
  const middle = busy ? width - big / 2 - step : width / 2;
  // The name, the room under it and the enlarged sphere, centered in the block's height.
  const nameH = TRIO.nameLine * nameK;
  const gap = TRIO.nameGap * k;
  const top = (height - (nameH + gap + big)) / 2;
  return { k, xs: [middle - step, middle, middle + step], y: top + nameH + gap + big / 2, nameY: top + nameH / 2, nameK };
}

/** The room the words must leave on the right for the trio while a review is in progress. */
export function trioRoom(): number {
  return Math.ceil(trioWidth(TRIO.busy));
}

/**
 * Where a section's name goes: centered above its sphere, but never past the block's edges (the
 * name of the sphere at an end is wider than what's left beside it). `w`: the name's width as
 * written, before it's drawn `spots.nameK` big.
 */
export function nameMiddle(i: number, w: number, spots: TrioSpots, width: number): number {
  const half = (w * spots.nameK) / 2;
  return Math.max(half, Math.min(width - half, spots.xs[i]!));
}

/**
 * Sphere `i`'s size through one round (0–1) while a review is in progress: all three grow and shrink
 * at the same time, each a third of a round behind the one on its left, so the swell passes along
 * them as one wave with none of them ever still (the owner asked for this in December 2026, in place
 * of one swelling at a time while the other two waited).
 */
export function beatScale(i: number, t: number): number {
  const phase = t - i / SECTIONS.length;
  return 1 + (TRIO.swell * (1 - Math.cos(2 * Math.PI * phase))) / 2;
}

/** Sphere `i`'s size sampled over one round: the input and output for the animation's interpolation. */
export function beatTrack(i: number): { at: number[]; scale: number[] } {
  const at = Array.from({ length: TRIO.samples + 1 }, (_, n) => n / TRIO.samples);
  return { at, scale: at.map((t) => beatScale(i, t)) };
}

/** Sphere `i`'s float at rest, sampled over one rise and fall (points up or down), each out of step with the others. */
export function floatTrack(i: number): { at: number[]; y: number[] } {
  const at = Array.from({ length: TRIO.samples + 1 }, (_, n) => n / TRIO.samples);
  return { at, y: at.map((t) => TRIO.rise * Math.sin(2 * Math.PI * (t + i / SECTIONS.length))) };
}

/** Which way sphere `i` is knocked when the enlarged one is tapped (right and down): the ends outward, the middle up. */
export function knockDir(i: number): { x: number; y: number } {
  return i === 0 ? { x: -1, y: 0.25 } : i === SECTIONS.length - 1 ? { x: 1, y: 0.25 } : { x: 0, y: -1 };
}

/**
 * The section a finger dragged `dx` points across the spheres (counted from where the swipe took
 * hold) has reached, having started on `from`: the enlarged sphere follows the finger, a section for
 * every `TRIO.swipe` points, so a swipe to the left goes to the section on the left.
 */
export function swipedTo(from: Section, dx: number): Section {
  return sectionAt(from, dx / TRIO.swipe);
}
