/**
 * The real pictures: a story's answer card opens on the photo from the page that settles it (a
 * test player's one wish: "show me the real picture"). Your troonooz server says where
 * the photo is (src/server/troolies-pictures.ts); it's asked for while the question is still on, and
 * loaded and measured, so it's ready when the answer is. Nobody waits for one: a story whose page has
 * none, or that's played without a server, gets a scene drawn from its emoji (Scene.tsx). No React Native imports, so it is
 * unit-tested.
 */

/** A photo ready to show: where it is, and its shape (its width over its height). */
export interface Photo {
  uri: string;
  ratio: number;
}

/** The narrowest a picture may be to be worth showing (its own pixels), and the shapes it's cut to. */
export const PHOTO = { least: 280, upright: 0.8, wide: 2.1 } as const;

const have = new Map<string, Photo | null>();
const asking = new Set<string>();
const listeners = new Set<() => void>();

/** The photo for a story's page, once it's here; null before, and when there's none. */
export const photoOf = (page: string): Photo | null => have.get(page) ?? null;

export function onPhoto(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** What a picture of this size becomes: null when it's only a scrap. */
export function toPhoto(uri: string, size: { width: number; height: number }): Photo | null {
  if (!(size.width >= PHOTO.least) || !(size.height > 0)) return null;
  return { uri, ratio: Math.max(PHOTO.upright, Math.min(PHOTO.wide, size.width / size.height)) };
}

/**
 * Asks for the photo on a story's page, once: `find` gives its address (from the server), `measure`
 * loads it and says how big it is. When the server can't be reached it's asked again another time.
 */
export async function wantPhoto(page: string, find: (page: string) => Promise<string | null>, measure: (uri: string) => Promise<{ width: number; height: number }>): Promise<void> {
  if (!page || have.has(page) || asking.has(page)) return;
  asking.add(page);
  try {
    const uri = await find(page);
    const photo = uri ? toPhoto(uri, await measure(uri).catch(() => ({ width: 0, height: 0 }))) : null;
    have.set(page, photo);
    if (photo) for (const tell of listeners) tell();
  } catch {
    // Not reachable, or a server from before the pictures: the emoji stays.
  } finally {
    asking.delete(page);
  }
}
