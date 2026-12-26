/**
 * Where everything in Troolies goes on a screen, from a small iPhone to an iPad: what you touch is
 * low, near your thumb, and what you read is in the middle. No React Native imports, so it is
 * unit-tested.
 */
import { titled, unstranded } from "./quotes";

/** The screen: its size, and the room the iPhone keeps at its top and bottom (points). */
export interface Frame {
  w: number;
  h: number;
  top: number;
  bottom: number;
}

export interface Layout extends Frame {
  /** The middle across, and the column everything sits in: a phone's width, even on an iPad. */
  cx: number;
  cw: number;
  left: number;
  /** The page all of it is on: the whole screen of an iPhone, and as tall as the largest one's in the middle of an iPad. (`top` and `bottom` take in what's left over it and under it.) */
  page: { y: number; h: number };
  /** The row at the top: ✕, the three spheres, the score. */
  hud: { y: number; h: number };
  /** The flight's little route of dots, under it. */
  route: number;
  /** Between the top row and the bottom button: where a story is told. */
  stage: { y: number; h: number };
  /** The two portals: their middles and size. */
  portal: { y: number; size: number; lie: number; troo: number };
  /** The bubble you flick. */
  bubble: { x: number; y: number; size: number };
  /** The room for the claim, between the portals and the bubble. */
  claim: { y: number; h: number };
  /** The button that flies on, along the bottom. */
  next: { y: number; h: number };
  /** Where the stars come from: the vanishing point. */
  far: { x: number; y: number };
  small: boolean;
}

export const COLUMN = 460;

/** The tallest page, between the room the screen keeps at its top and bottom (points): the largest iPhone's. */
export const PAGE = 870;

export function layoutFor(screen: Frame): Layout {
  const over = Math.max(0, Math.round((screen.h - screen.top - screen.bottom - PAGE) / 2));
  const f = { ...screen, top: screen.top + over, bottom: screen.bottom + over };
  const page = { y: over, h: f.h - 2 * over };
  const cw = Math.min(COLUMN, f.w);
  const cx = f.w / 2;
  const left = cx - cw / 2;
  const small = f.h - f.top - f.bottom < 680;
  const hud = { y: f.top + (small ? 2 : 6), h: 44 };
  const route = hud.y + hud.h + (small ? 7 : 10);
  const tall = small ? 52 : 58;
  const next = { h: tall, y: f.h - Math.max(f.bottom, 12) - tall - (small ? 2 : 6) };
  const stage = { y: route + 16, h: next.y - (route + 16) - 10 };
  const size = Math.round(Math.max(100, Math.min(small ? 108 : 144, cw * 0.345)));
  const portalY = route + (small ? 16 : 26) + size / 2;
  const bubbleSize = small ? 84 : 98;
  const bubbleY = f.h - Math.max(f.bottom, 16) - (small ? 62 : 78);
  const claimY = portalY + size / 2 + (small ? 12 : 20);
  return {
    ...f,
    cx,
    cw,
    left,
    page,
    hud,
    route,
    stage,
    portal: { y: portalY, size, lie: left + cw * 0.245, troo: left + cw * 0.755 },
    bubble: { x: cx, y: bubbleY, size: bubbleSize },
    claim: { y: claimY, h: bubbleY - bubbleSize / 2 - (small ? 22 : 34) - claimY },
    next,
    far: { x: cx, y: Math.round(page.y + page.h * 0.4) },
    small,
  };
}

/** The Big One: its planet's middle and size, with room on its left for Oo; where what's said starts under it; and where it hangs for the last throw. */
export function bossSpots(l: Layout) {
  const size = l.small ? 136 : Math.round(Math.min(196, l.page.h * 0.232));
  const y = l.route + (l.small ? 12 : 20) + size / 2;
  return { size, x: l.cx + Math.round(size * 0.29), y, below: y + size / 2 + (l.small ? 9 : 15), last: { x: l.cx, y: Math.round(l.page.y + l.page.h * (l.small ? 0.37 : 0.39)) } };
}

/** The size of a claim's lettering: smaller when it's long, or the screen is small. */
export function claimSize(letters: number, small: boolean): number {
  const base = letters > 74 ? 21.5 : letters > 52 ? 23.5 : 26;
  return small ? base - 2 : base;
}

/** The three statements of Pop the Lie: each one's top, for boxes `h` tall in the room there is. */
export function trioTops(l: Layout, headBottom: number, h: number): number[] {
  const room = l.next.y + l.next.h - headBottom;
  const gap = Math.max(8, Math.min(22, (room - 3 * h) / 4));
  const start = headBottom + Math.max(gap, (room - 3 * h - 2 * gap) / 2);
  return [0, 1, 2].map((i) => start + i * (h + gap));
}

/**
 * The real picture by itself, on its white paper: as wide as the page less `side` on each side, and at
 * most `tall` of its height, with `edge` around the picture and `foot` under it for who it's from.
 */
export const PRINT = { side: 18, edge: 10, foot: 38, tall: 0.5 } as const;

/** The paper's size at full size, for a picture of this shape (its width over its height). */
export function printSize(l: Layout, ratio: number): { w: number; h: number } {
  const w = Math.min(l.cw - 2 * (PRINT.side + PRINT.edge), l.h * PRINT.tall * ratio);
  return { w: w + 2 * PRINT.edge, h: w / ratio + PRINT.edge + PRINT.foot };
}

/**
 * The picture an answer opens on (Scene.tsx, Reveal.tsx): over its story, as wide as the glass. `scene`:
 * the shape of one that's drawn (its width over its height). A photo keeps its own, `trim`med a little at
 * its sides, since the punch line lies over its foot, and never more upright than `upright` or longer
 * than `long`. `clear`, `clearSmall` and `open`: how much of it is clear of words at the least, on a
 * small iPhone, and with the card's "more" folded out or its words as small as they go (points). `fade`: how far over the punch line it
 * starts to melt into the glass. `up`: of what's cut off a tall one, the share at its top. `emoji`: how big a
 * scene's emoji is up close (points; never drawn larger than an iPhone has it).
 */
export const SHOT = { scene: 1.5, trim: 0.74, upright: 1.15, long: 1.6, clear: 78, clearSmall: 54, open: 40, fade: 38, up: 0.3, emoji: 96, popMs: 300, comeUpMs: 640 } as const;

/** How tall the picture is, `w` wide, with `room` for it and `words` lying over it (points), and whether it's `short` of room: the words have to give way then. */
export function shotHeight(w: number, ratio: number | null, room: number, words: number, { small, open }: { small: boolean; open: boolean }): { h: number; short: boolean } {
  const best = w / (ratio === null ? SHOT.scene : Math.min(SHOT.long, Math.max(SHOT.upright, ratio * SHOT.trim)));
  const least = words + (open ? SHOT.open : small ? SHOT.clearSmall : SHOT.clear);
  return { h: Math.round(Math.max(least, Math.min(best, room))), short: room < least };
}

/** How wide each of Orbitron Bold's capitals is, in shares of the letters' size, from the font itself (about 0.83 where it isn't listed). */
const WIDE: Record<string, number> = { E: 0.77, F: 0.72, I: 0.21, J: 0.78, K: 0.8, L: 0.78, M: 0.93, P: 0.79, Q: 0.88, T: 0.76, V: 1, W: 1.18, "1": 0.39, "4": 0.73, "7": 0.66, " ": 0.31, "!": 0.22, "?": 0.68, "-": 0.52, "+": 0.45, ",": 0.23, ".": 0.23, "’": 0.22 };

/** How wide a word is in the raised lettering (BigType), in shares of its size, with the letters' spacing and thickness: what to divide the room by for the largest it can be. */
export function wordWidth(text: string): number {
  return [...text].reduce((n, c) => n + (WIDE[c] ?? 0.83) + 0.05, 0.13);
}

/** The size at which a line of its capitals, flat and `apart` points from each other, fits its room: `size`, or as much smaller as it takes. */
export const capsSize = (text: string, width: number, size: number, apart: number) => Math.min(size, (width - apart * text.length) / [...text].reduce((n, c) => n + (WIDE[c] ?? 0.83), 0));

/** The letters that are a good deal wider than the rest, for a line that has little else: somebody's own words may be all W's. */
const BROAD: Record<string, number> = { W: 1.07, M: 0.95, m: 0.93, w: 0.86, "@": 1.05, "%": 0.98, "—": 1.05, "…": 1.05 };
/** How wide a character really is, about: an emoji, or one of those written on a square, takes more than a letter; what only changes the one before it, nothing. */
function broad(c: string): number {
  const at = c.codePointAt(0)!;
  if (at === 0x200d || (at >= 0xfe00 && at <= 0xfe0f) || (at >= 0x1f3fb && at <= 0x1f3ff)) return 0;
  if (at >= 0x2190) return (at >= 0x3000 && at <= 0x9fff) || (at >= 0xac00 && at <= 0xd7a3) ? 1.08 : 1.36;
  return BROAD[c] ?? (/[A-Z]/.test(c) ? 0.74 : c === " " ? 0.24 : 0.45);
}

/** About how wide a line is in the iPhone's own heavy lettering, in shares of its size: a little more than it takes, so what's sized by it always fits. */
export function lineWidth(text: string): number {
  const all = [...text];
  const usual = all.reduce((n, c) => n + (c === " " ? 0.27 : /[.,:;’'!|]/.test(c) ? 0.32 : /[A-Z×]/.test(c) ? 0.76 : 0.61), 0);
  return Math.max(usual, all.reduce((n, c) => n + broad(c), 0));
}

/** What's said after an answer, and the points after it, as large as they are on the answer card. */
export const SAID = { words: 15.5, points: 14 };
/** Whether the points go on one line with the last of the words (whatever no-break spaces hold together) in a column `room` wide, in text `grown` that much. Where they don't, holding them to it would cut them in two. */
export const pointsBeside = (words: string, points: string, room: number, grown: number): boolean =>
  ((lineWidth(words.slice(words.lastIndexOf(" ") + 1)) + 0.54) * SAID.words + wordWidth(points) * SAID.points) * grown <= room;

/** Lettering a step or two lighter than that is about this much narrower. */
export const LIGHTER = 0.95;

/** On how many lines `text` goes at a size: a word that doesn't fit on a line goes to the next. */
export function linesAt(text: string, width: number, size: number): number {
  let [lines, used] = [1, 0];
  for (const word of text.split(" ")) {
    const w = lineWidth(word) * size;
    const both = used ? used + 0.27 * size + w : w;
    if (used && both > width) lines += 1;
    used = used && both > width ? w : both;
  }
  return lines;
}

/** How wide each letter of a heavy line is, in shares of its size: a fair guess for the iPhone's own (halfway between two others much like it), where `lineWidth` is one that's never too small. About 0.6 where it isn't listed. */
const HEAVY = new Map(
  (
    [
      [0, "\u2060"],
      [0.24, " \u00a0"],
      [0.27, "ijlI"],
      [0.3, "’‘"],
      [0.33, ".,:/|"],
      [0.36, "ft!;()"],
      [0.39, "r-"],
      [0.51, "1"],
      [0.54, "z“”"],
      [0.57, "aceksxJ7"],
      [0.63, "bdghnpquETZ02345689$"],
      [0.67, "PSBR&"],
      [0.72, "CDKUVXY"],
      [0.76, "AHNGOQ"],
      [0.81, "w"],
      [0.9, "mM"],
      [0.97, "W%"],
    ] as const
  ).flatMap(([wide, letters]) => [...letters].map((c) => [c, wide] as const)),
);
const heavyWidth = (text: string): number => [...text].reduce((n, c) => n + (HEAVY.get(c) ?? 0.6), 0);
/** On how many lines a text goes in a room that wide (in shares of its letters' size). */
function heavyLines(words: readonly number[], room: number): number {
  let [lines, used] = [1, 0];
  for (const w of words) {
    const both = used ? used + 0.24 + w : w;
    if (used && both > room) lines += 1;
    used = used && both > room ? w : both;
  }
  return lines;
}

/**
 * How wide to make a text for its lines to come out about as long as each other, on as many of them as it takes anyway. Left alone, a
 * text fills each line and leaves what's over for the last: "The password for the / Louvre’s security camera / server was / once
 * “LOUVRE.”" (It's worked out roughly, so it gets a little more room than that: a line too many would look worse than an uneven one.)
 */
export function evenWidth(text: string, width: number, size: number): number {
  const words = text.split(" ").map(heavyWidth);
  const lines = heavyLines(words, width / size);
  if (lines === 1) return width;
  // (Never narrower than its longest word, with whatever no-break spaces hold to that: it would be cut in two.)
  let [lo, hi] = [Math.min(width, Math.max(width / 2, Math.max(...words) * size * 1.04)), width];
  while (hi - lo > 1) {
    const mid = (lo + hi) / 2;
    if (heavyLines(words, mid / size) > lines) lo = mid;
    else hi = mid;
  }
  return Math.min(width, Math.ceil(hi * 1.06));
}

/**
 * A few short sentences that need a second line, with the last one on it: a joke's punch gets a line of
 * its own. Where they don't fit that way, only the last word is kept from ending up alone; and not even that
 * where what's held together ("100 years overdue.") is wider than a line: an iPhone would cut a word in two for it.
 */
export function inTwo(said: string, width: number, size: number): string {
  const text = titled(said);
  const fits = (s: string) => lineWidth(s) * size <= width;
  for (let i = text.length - 2; !fits(text) && i > 0; i--) {
    const [before, after] = [text.slice(0, i), text.slice(i + 1)];
    if (text[i] === " " && /[.!?]$/.test(before) && fits(before) && fits(after)) return `${before}\n${after}`;
  }
  const whole = (s: string) => s.split(" ").every((w) => heavyWidth(w) * size * 1.04 <= width);
  return [15, 11, 0].map((longest) => unstranded(text, longest)).find(whole) ?? said;
}

/** The largest of `sizes` at which `text`, in heavy lettering with lines `lead` times as far apart, fits a box. */
export function sizeIn(text: string, width: number, height: number, sizes: readonly number[], lead = 1.31): number {
  const fits = (size: number) => linesAt(text, width, size) * size * lead <= height;
  return sizes.find(fits) ?? sizes[sizes.length - 1]!;
}

/** What somebody says in a bubble that's always the same size: as large as fits (`sizeIn`), and in lines that don't leave a word alone (`inTwo`), where there's room for that. */
export function saidIn(text: string, width: number, height: number, sizes: readonly number[], lead = 1.24): { text: string; size: number } {
  const size = sizeIn(text, width, height, sizes, lead);
  const two = inTwo(text, width, size);
  const lines = two.split("\n").reduce((n, line) => n + linesAt(line, width, size), 0);
  return { text: lines * size * lead <= height ? two : text, size };
}

/** The size at which a line fits its room: `size`, or as much smaller as it takes, down to `least`. (An iPhone can shrink a line by itself; a browser cuts it off.) */
export const lineSize = (text: string, width: number, size: number, least: number) => Math.max(least, Math.min(size, width / lineWidth(text)));

/** The size at which each of a text's own lines fits its room. */
export const linesSize = (text: string, width: number, size: number, least: number) => Math.min(...text.split("\n").map((line) => lineSize(line, width, size, least)));

/** The size at which a few words can go on as many lines as they like with none of them cut in two: `size`, or as much smaller as the longest word takes, down to `least`. (Words with a no-break space between them are one.) */
export const wordsSize = (text: string, width: number, size: number, least: number) => Math.max(least, Math.min(size, width / Math.max(...text.split(/[ \n-]+/).map(lineWidth))));

/** A story's foot: the space between its two sides, and the smallest a page's name may be there (points, before the iPhone's larger text). */
export const LINKS = { gap: 14, least: 11.5 };

/**
 * How the foot of a story is laid out, `width` points of it: the name of the page that settles it (or of
 * both), and beside it the button to stump a friend, in letters of `button.letters` points, as large as they
 * get, with `button.around` at its sides. The names are `size` points large, or as much smaller as it takes
 * for no word to be cut in two; where that would be too small to read, the button goes under them.
 * `grown`: how much larger the iPhone makes the names.
 */
export function footOf(names: readonly string[], width: number, size: number, grown: number, button: { letters: number; around: number } | null): { size: number; stacked: boolean } {
  const at = (room: number, least: number) => Math.min(...names.map((name) => wordsSize(`${name}\u00a0›`, room / LIGHTER / grown, size, least)));
  // (It's at its widest once the question has gone out.)
  const beside = button ? at(width - LINKS.gap - lineWidth("Send the answer") * LIGHTER * button.letters - button.around, 0) : 0;
  return beside >= LINKS.least ? { size: beside, stacked: false } : { size: at(width, LINKS.least), stacked: true };
}

/** The size of a note at the top of a flight, on one line `width` points wide. */
export const noteSize = (text: string, width: number) => lineSize(text, width, NOTE.size, NOTE.least);
export const NOTE = { size: 14.5, least: 11 };
