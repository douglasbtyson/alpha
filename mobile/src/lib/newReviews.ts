/**
 * The in-app notice for a review that finishes while you're reading another one (the owner asked
 * for this in December 2026): "New post review" or "New product review", followed by its title, at
 * the top of the page. Several that finish close together share one notice, their titles under one
 * another. Tapping it opens the newest; it goes by itself after a few seconds. No React Native
 * imports, so it is unit-tested.
 */
export const NOTICE = {
  /** How long the notice stays after the last review joined it (ms). */
  showMs: 8000,
  /** Fading in and out (ms). */
  fadeMs: 440,
  /** The most titles it lists. */
  most: 3,
};

/** A review that has just finished: its report, what kind it is, and its title once known. */
export interface NewReview {
  id: string;
  kind: "posts" | "products" | "nothing";
  title: string | null;
}

/** One part of the notice: what it says first, and the titles after it. */
export interface NoticeGroup {
  kind: "posts" | "products";
  heading: string;
  titles: string[];
}

/**
 * What the notice says: post reviews, then product reviews, each "New post review" (or "2 new post
 * reviews") followed by their titles, newest first. Something with nothing to verify counts as a
 * post, as on HQ.
 */
export function noticeGroups(items: NewReview[]): NoticeGroup[] {
  const groups: NoticeGroup[] = [];
  for (const kind of ["posts", "products"] as const) {
    const mine = items.filter((r) => (r.kind === "products" ? "products" : "posts") === kind);
    if (!mine.length) continue;
    const word = kind === "posts" ? "post" : "product";
    const heading = mine.length === 1 ? `New ${word} review` : `${mine.length} new ${word} reviews`;
    const titles = mine.map((r) => r.title?.trim()).filter((t): t is string => Boolean(t));
    groups.push({ kind, heading, titles: titles.slice(0, NOTICE.most) });
  }
  return groups;
}

/** What VoiceOver reads: "New post review: Shark on Flooded I-95". */
export function noticeSaid(items: NewReview[]): string {
  return noticeGroups(items)
    .map((g) => (g.titles.length ? `${g.heading}: ${g.titles.join(", ")}` : g.heading))
    .join(". ");
}

/** The list with one more review, newest first; one already on it only has its kind and title brought up to date. */
export function withReview(items: NewReview[], next: NewReview): NewReview[] {
  const i = items.findIndex((r) => r.id === next.id);
  if (i < 0) return [next, ...items];
  const copy = [...items];
  copy[i] = { ...items[i]!, kind: next.kind, title: next.title ?? items[i]!.title };
  return copy;
}

/** What the notice says for a review stopped because there was nothing to verify (the owner's words, December 2026). */
export const IRRELEVANT_NOTE = "Review irrelevant";

/**
 * Whether a review has just been stopped as irrelevant (nothing to verify: your troonooz server
 * stops it and keeps nothing; the owner asked for this in December 2026), between two lists of
 * running reviews: one that was in progress, or that started and ended between two looks.
 */
export function irrelevantSince(
  before: readonly { id: string; status: string }[],
  now: readonly { id: string; status: string; error_code?: string; finished_at?: string | null }[],
  at: number,
): boolean {
  const seen = new Map(before.map((j) => [j.id, j.status]));
  return now.some((j) => {
    if (j.status !== "error" || j.error_code !== "irrelevant") return false;
    const was = seen.get(j.id);
    if (was) return was === "running";
    return Boolean(j.finished_at) && at - Date.parse(j.finished_at!) < 15_000;
  });
}

let shown: NewReview[] = [];
let note: string | null = null;
/** How many screens are keeping the notice back (`holdNotice`), and what's on it then. */
let holds = 0;
const NONE: NewReview[] = [];
const listeners = new Set<() => void>();
const tell = () => {
  for (const l of [...listeners]) l();
};

/** The reviews on the notice now (none: no notice). */
export function newReviews(): NewReview[] {
  return holds ? NONE : shown;
}

/**
 * Keeps the notice back, and gives back what lets it go again: what finishes in the meantime is on it
 * then. For when the phone isn't in its owner's hands alone: in Troolies' Lie to the Table it goes from
 * one person to the next, and in a Face-Off the notice would lie right under somebody's hand.
 */
export function holdNotice(): () => void {
  let mine = true;
  if (++holds === 1) tell();
  return () => {
    if (!mine) return;
    mine = false;
    if (--holds === 0) tell();
  };
}

/** Puts a review that has just finished on the notice. */
export function announce(next: NewReview): void {
  shown = withReview(shown, next);
  tell();
}

/** The plain line the notice says now ("Review irrelevant"), if any. */
export function plainNote(): string | null {
  return holds ? null : note;
}

/** Has the notice say a plain line, with nothing to open. */
export function say(text: string): void {
  note = text;
  tell();
}

/** A review that has been opened needs no announcing anymore: from the iPhone's notification, say, while the notice was kept back. */
export function noticeSeen(id: string): void {
  const left = shown.filter((r) => r.id !== id);
  if (left.length === shown.length) return;
  shown = left;
  tell();
}

/** Takes the notice away. */
export function dismissNotice(): void {
  if (!shown.length && note === null) return;
  shown = [];
  note = null;
  tell();
}

export function onNotice(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
