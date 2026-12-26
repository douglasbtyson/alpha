/**
 * My Sky's pictures. Each corner of the globe is a constellation the way an old star map has them: a
 * drawing with its stars inside. Its stories are the stars, and every one uncovered draws a little more of
 * the picture, until it's whole and turns to gold. All of it is lines and rings, drawn here with x across
 * and y up from the middle, from -1 to 1. No React Native imports, so it is unit-tested.
 */
import type { Story, Topic } from "./types";

export type Point = readonly [x: number, y: number];
/** A line through some points, or a ring: its middle and its radius. */
export type Stroke = { line: readonly Point[] } | { ring: readonly [x: number, y: number, r: number] };

export interface Figure {
  /** All the way around it: its stars are inside. */
  outline: readonly Point[];
  /** What else is drawn, after the outline. */
  strokes: readonly Stroke[];
  /** How it's coming along: barely begun, under a half, over a half, nearly there, and whole. */
  says: readonly [string, string, string, string, string];
}

/** The other half of something that's the same on both sides, back up from its foot. */
const mirrored = (half: readonly Point[]): Point[] => [...half, ...[...half].reverse().map(([x, y]): Point => [-x, y])];
const turned = (points: readonly Point[], degrees: number, [cx, cy]: Point = [0, 0]): Point[] => {
  const a = (degrees * Math.PI) / 180;
  return points.map(([x, y]): Point => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]);
};

const ROCKET_LEAN = -32;
const lean = (points: readonly Point[]) => turned(points, ROCKET_LEAN);
const [WINDOW] = lean([[0, 0.3]]) as [Point];

export const FIGURES: Record<Topic, Figure> = {
  // A robot.
  ai: {
    outline: mirrored([[0.12, 0.56], [0.62, 0.56], [0.76, 0.42], [0.76, 0.14], [0.94, 0.14], [0.94, -0.24], [0.76, -0.24], [0.76, -0.62], [0.62, -0.76], [0.2, -0.76]]),
    strokes: [{ line: [[0, 0.56], [0, 0.76]] }, { ring: [0, 0.87, 0.11] }, { ring: [-0.34, 0.14, 0.19] }, { ring: [0.34, 0.14, 0.19] }, { line: [[-0.4, -0.3], [-0.2, -0.44], [0, -0.3], [0.2, -0.44], [0.4, -0.3]] }],
    says: ["So far, it’s an ear.", "It’s starting to look at you.", "It says it’s not a robot.", "Almost awake.", "It’s alive! And very polite."],
  },
  // A camera.
  photos: {
    outline: [[-0.34, 0.66], [0.34, 0.66], [0.46, 0.44], [0.84, 0.44], [0.94, 0.34], [0.94, -0.6], [0.84, -0.7], [-0.84, -0.7], [-0.94, -0.6], [-0.94, 0.34], [-0.84, 0.44], [-0.46, 0.44]],
    strokes: [{ ring: [0, -0.1, 0.42] }, { ring: [0, -0.1, 0.25] }, { ring: [0.7, 0.22, 0.09] }, { line: [[-0.76, 0.44], [-0.76, 0.56], [-0.56, 0.56], [-0.56, 0.44]] }],
    says: ["Still blurry.", "Coming into focus.", "Hold that pose.", "Say cheese.", "Got it. And nobody blinked."],
  },
  // A rocket.
  space: {
    outline: lean([[0, 1], [0.17, 0.78], [0.29, 0.48], [0.33, 0.12], [0.31, -0.2], [0.62, -0.5], [0.62, -0.84], [0.24, -0.62], [-0.24, -0.62], [-0.62, -0.84], [-0.62, -0.5], [-0.31, -0.2], [-0.33, 0.12], [-0.29, 0.48], [-0.17, 0.78]]),
    strokes: [{ ring: [WINDOW[0], WINDOW[1], 0.15] }, { line: lean([[-0.27, -0.36], [0.27, -0.36]]) }, { line: lean([[-0.16, -0.68], [-0.1, -0.92], [0, -0.8], [0.1, -1.02], [0.16, -0.68]]) }],
    says: ["Only a plan so far.", "The nose is on.", "Fins, check. Window, check.", "Ten, nine, eight…", "Liftoff!"],
  },
  // A shark.
  nature: {
    outline: [[-0.16, 0.42], [0.14, 0.9], [0.24, 0.36], [0.5, 0.2], [0.7, 0.1], [0.98, 0.56], [0.88, 0.04], [0.98, -0.34], [0.68, -0.1], [0.4, -0.24], [0.08, -0.38], [0.14, -0.8], [-0.3, -0.42], [-0.62, -0.34], [-0.86, -0.18], [-0.98, 0.04], [-0.8, 0.24], [-0.5, 0.38]],
    strokes: [{ ring: [-0.62, 0.13, 0.055] }, { line: [[-0.9, -0.1], [-0.78, -0.04], [-0.72, -0.14], [-0.63, -0.03], [-0.56, -0.13], [-0.47, -0.02]] }, { line: [[-0.26, 0.16], [-0.32, 0], [-0.26, -0.16]] }, { line: [[-0.14, 0.18], [-0.2, 0], [-0.14, -0.18]] }],
    says: ["So far, just a fin. Stay calm.", "It has a tail now.", "We’re going to need a bigger sky.", "It can almost smile.", "One whole shark, and no highway in sight."],
  },
  // A flask.
  science: {
    outline: [[-0.24, 0.92], [0.24, 0.92], [0.24, 0.34], [0.86, -0.66], [0.84, -0.84], [0.7, -0.92], [-0.7, -0.92], [-0.84, -0.84], [-0.86, -0.66], [-0.24, 0.34]],
    strokes: [{ line: [[-0.36, 0.92], [0.36, 0.92]] }, { line: [[-0.55, -0.16], [-0.28, -0.08], [0, -0.16], [0.28, -0.24], [0.55, -0.16]] }, { ring: [-0.24, -0.52, 0.13] }, { ring: [0.24, -0.62, 0.09] }, { ring: [0.02, 0.16, 0.07] }],
    says: ["Nothing in it yet.", "Something’s in there.", "It just bubbled.", "Stand back a little.", "It works! Nobody knows what it does."],
  },
  // A computer.
  tech: {
    outline: [[-0.72, 0.9], [0.72, 0.9], [0.82, 0.8], [0.82, -0.3], [0.72, -0.4], [0.62, -0.4], [0.94, -0.84], [-0.94, -0.84], [-0.62, -0.4], [-0.72, -0.4], [-0.82, -0.3], [-0.82, 0.8]],
    strokes: [{ line: [[-0.6, 0.7], [0.6, 0.7], [0.6, -0.16], [-0.6, -0.16], [-0.6, 0.7]] }, { ring: [-0.22, 0.42, 0.06] }, { ring: [0.22, 0.42, 0.06] }, { line: [[-0.28, 0.18], [-0.16, 0.06], [0.16, 0.06], [0.28, 0.18]] }, { line: [[-0.66, -0.58], [0.66, -0.58]] }],
    says: ["Still booting.", "Loading. Please wait.", "Have you tried turning it off and on?", "One last update.", "It works. Nobody touch anything."],
  },
  // A piggy bank.
  money: {
    outline: [[-0.12, 0.5], [0.2, 0.5], [0.36, 0.45], [0.5, 0.68], [0.62, 0.3], [0.7, 0.14], [0.9, 0.14], [0.9, -0.2], [0.7, -0.22], [0.52, -0.42], [0.5, -0.78], [0.26, -0.78], [0.22, -0.54], [-0.24, -0.54], [-0.28, -0.78], [-0.52, -0.78], [-0.56, -0.38], [-0.74, -0.1], [-0.74, 0.12], [-0.6, 0.34], [-0.38, 0.46]],
    strokes: [{ ring: [0.48, 0.12, 0.05] }, { line: [[-0.14, 0.38], [0.14, 0.38]] }, { ring: [0, 0.78, 0.17] }, { line: [[-0.74, 0.04], [-0.86, 0.1], [-0.84, 0.24], [-0.94, 0.26]] }],
    says: ["It has one coin in it.", "It jingles.", "Getting heavy.", "Nearly full.", "Full. And nobody gets a hammer."],
  },
  // A pizza.
  food: {
    outline: [[-0.86, 0.5], [-0.8, 0.68], [-0.5, 0.82], [0, 0.9], [0.5, 0.82], [0.8, 0.68], [0.86, 0.5], [0.7, 0.4], [0.02, -0.94], [-0.02, -0.94], [-0.7, 0.4]],
    strokes: [{ line: [[-0.7, 0.4], [-0.4, 0.54], [0, 0.6], [0.4, 0.54], [0.7, 0.4]] }, { ring: [-0.26, 0.2, 0.17] }, { ring: [0.26, 0.12, 0.15] }, { ring: [-0.02, -0.34, 0.14] }],
    says: ["Only the crust so far.", "The cheese is on.", "Somebody ordered pepperoni.", "It smells ready.", "One whole slice, and nobody ate it."],
  },
  // A temple.
  history: {
    outline: [[0, 0.94], [0.92, 0.46], [0.92, 0.28], [0.74, 0.28], [0.74, -0.56], [0.94, -0.56], [0.94, -0.8], [-0.94, -0.8], [-0.94, -0.56], [-0.74, -0.56], [-0.74, 0.28], [-0.92, 0.28], [-0.92, 0.46]],
    strokes: [{ line: [[-0.74, 0.28], [0.74, 0.28]] }, { line: [[-0.74, -0.56], [0.74, -0.56]] }, ...[-0.44, -0.15, 0.15, 0.44].map((x): Stroke => ({ line: [[x, 0.28], [x, -0.56]] })), { ring: [0, 0.56, 0.12] }],
    says: ["Rome wasn’t built in a day.", "The roof is on.", "Up come the walls.", "They’re doing the columns.", "Done. It took less than 100 years."],
  },
  // The slate that claps on a movie set.
  culture: {
    outline: [[-0.88, 0.3], [-0.94, 0.52], [0.8, 0.94], [0.86, 0.72], [-0.6, 0.36], [0.88, 0.36], [0.88, -0.74], [0.8, -0.82], [-0.8, -0.82], [-0.88, -0.74]],
    strokes: [{ line: [[-0.5, 0.4], [-0.58, 0.6]] }, { line: [[-0.14, 0.48], [-0.22, 0.69]] }, { line: [[0.22, 0.57], [0.14, 0.78]] }, { line: [[0.58, 0.66], [0.5, 0.87]] }, { line: [[-0.88, 0.12], [0.88, 0.12]] }, { line: [[-0.2, -0.12], [-0.2, -0.62], [0.26, -0.37], [-0.2, -0.12]] }],
    says: ["They’re still casting.", "Scene one, take twelve.", "Halfway through the popcorn.", "Quiet on the set!", "That’s a wrap!"],
  },
};

/** Whether a point is inside a shape. */
function isInside(outline: readonly Point[], [x, y]: Point): boolean {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, ay] = outline[j]!;
    const [bx, by] = outline[i]!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

/** How far a point is from a line. */
function offLine(line: readonly Point[], [x, y]: Point): number {
  let near = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1]!;
    const dx = line[i]![0] - ax;
    const dy = line[i]![1] - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    near = Math.min(near, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return near;
}
const off = (s: Stroke, p: Point) => ("ring" in s ? Math.abs(Math.hypot(p[0] - s.ring[0], p[1] - s.ring[1]) - s.ring[2]) : offLine(s.line, p));
const closed = (outline: readonly Point[]): Stroke => ({ line: [...outline, outline[0]!] });

/** The middle of a shape: its center of gravity. */
function middleOf(outline: readonly Point[]): Point {
  let area = 0;
  let x = 0;
  let y = 0;
  outline.forEach(([bx, by], i) => {
    const [ax, ay] = outline[(i + outline.length - 1) % outline.length]!;
    const cross = ax * by - bx * ay;
    area += cross;
    x += (ax + bx) * cross;
    y += (ay + by) * cross;
  });
  return [x / (3 * area), y / (3 * area)];
}

/** How far a picture's stars stay from its outline, and from what's drawn inside it. */
const CLEAR = { edge: 0.07, inner: 0.055 };

/** The stars of a picture, and how far apart they are. */
export interface Stars {
  at: Point[];
  apart: number;
}
const kept = new Map<string, Stars>();

/**
 * `n` stars spread evenly over a picture and clear of its lines, from its middle outward: a sunflower's
 * spiral, as wide as it can be with that many of its seeds landing inside.
 */
export function starsIn(topic: Topic, n: number): Stars {
  const key = `${topic}${n}`;
  const had = kept.get(key);
  if (had) return had;
  const { outline, strokes } = FIGURES[topic];
  const middle = middleOf(outline);
  const edge = closed(outline);
  const far = Math.max(...outline.map((p) => Math.hypot(p[0] - middle[0], p[1] - middle[1])));
  const seeds = (wide: number): Point[] => {
    const out: Point[] = [];
    for (let i = 0; ; i++) {
      const r = wide * Math.sqrt(i + 0.5);
      if (r > far) return out;
      const a = i * 2.399963 + 0.8;
      const p: Point = [middle[0] + Math.cos(a) * r, middle[1] + Math.sin(a) * r];
      if (isInside(outline, p) && off(edge, p) >= CLEAR.edge && strokes.every((s) => off(s, p) >= CLEAR.inner)) out.push(p);
    }
  };
  // Half as wide has room for four times as many: so a few tries come close, and small steps do the rest.
  let wide = 0.12;
  let at = seeds(wide);
  for (let i = 0; i < 4; i++) at = seeds((wide *= Math.sqrt((at.length + 0.5) / (n + 0.5))));
  while (at.length < n) at = seeds((wide *= 0.975));
  at = at.slice(0, n);
  let apart = 1;
  at.forEach((a, i) => {
    for (let j = 0; j < i; j++) apart = Math.min(apart, Math.hypot(a[0] - at[j]![0], a[1] - at[j]![1]));
  });
  const stars = { at, apart };
  kept.set(key, stars);
  return stars;
}

/** One straight bit of a picture (`a` to `b`), or a ring of it, and whether it's drawn yet. */
export type Bit = { a: Point; b: Point; drawn: boolean } | { ring: readonly [number, number, number]; drawn: boolean };

/** A picture with this share of it (0 to 1) drawn: its outline first, then what's inside. A ring is there or it isn't. */
export function drawnTo({ outline, strokes }: Figure, share: number): Bit[] {
  const all: Stroke[] = [closed(outline), ...strokes];
  const longOf = (s: Stroke) => ("ring" in s ? 2 * Math.PI * s.ring[2] : s.line.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - s.line[i - 1]![0], p[1] - s.line[i - 1]![1]) : 0), 0));
  let left = share >= 1 ? Infinity : share * all.reduce((sum, s) => sum + longOf(s), 0);
  const out: Bit[] = [];
  for (const s of all) {
    if ("ring" in s) {
      left -= longOf(s);
      out.push({ ring: s.ring, drawn: left >= -1e-9 });
      continue;
    }
    for (let i = 1; i < s.line.length; i++) {
      const a = s.line[i - 1]!;
      const b = s.line[i]!;
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const t = left / long;
      left -= long;
      if (t >= 1 || t <= 0) out.push({ a, b, drawn: t >= 1 });
      else {
        const p: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        out.push({ a, b: p, drawn: true }, { a: p, b, drawn: false });
      }
    }
  }
  return out;
}

/** How far along a picture is, with this many of its stars out: nothing yet, one of four quarters, or whole. */
const stageOf = (lit: number, all: number) => (lit <= 0 ? -1 : lit >= all ? 4 : Math.min(3, Math.floor((lit / all) * 4)));
/** What's said about it then. */
export const saidOf = ({ says }: Figure, lit: number, all: number): string => says[Math.max(0, stageOf(lit, all))]!;

/** What a flight drew: how many of the picture's stars were out before it, and are now, of how many. */
export interface Drew {
  topic: Topic;
  was: number;
  now: number;
  all: number;
}

/**
 * The picture that got somewhere on a flight (`marks`, its answers): begun, a quarter further, or whole.
 * With more than one, the furthest along; null when none did, so what's said about it is always news.
 * `met`: what's known of each story, this flight included. Its star is new when it was met on `day` for
 * the first time, and hadn't been told on any day before that, at a table or in a post.
 */
export function drewOn(stories: readonly Story[], met: Readonly<Record<string, { n: number; last: string; jokes?: Readonly<Partial<Record<string, string>>> } | undefined>>, marks: readonly { id: string }[], day: string): Drew | null {
  const fresh = new Set(marks.flatMap(({ id }) => (met[id]?.n === 1 && met[id].last >= day && !Object.values(met[id].jokes ?? {}).some((on) => on! < day) ? [id] : [])));
  const topics = [...new Set(stories.flatMap((s) => (fresh.has(s.id) ? [s.topic] : [])))];
  const drew = topics.map((topic): Drew => {
    const mine = stories.filter((s) => s.topic === topic);
    const now = mine.filter((s) => met[s.id]).length;
    return { topic, was: now - mine.filter((s) => fresh.has(s.id)).length, now, all: mine.length };
  });
  return drew.filter((d) => stageOf(d.now, d.all) > stageOf(d.was, d.all)).sort((a, b) => b.now / b.all - a.now / a.all)[0] ?? null;
}
