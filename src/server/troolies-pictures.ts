/**
 * The real pictures on Troolies' answer cards: once a story is told, the game shows the photo from
 * the page that settles it. A test player asked for exactly this ("show me the real picture"), and
 * it's what makes a strange true story land. It's the preview picture that page names for itself,
 * read the way the pictures on HQ's feed are (analysis/thumbs.ts): only public https pages, only the
 * top of the page, a few seconds at most, and no Claude, so it costs nothing. The iPhone loads the
 * picture itself; troonooz keeps only its address (data/troolies-pictures.json), so each page is
 * read about once a month however many people play. A page that names none, or only its site's logo,
 * leaves its story with its emoji.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { publicHttps } from "../analysis/thumbs.js";

const DAY_MS = 86_400_000;

export const PICTURES_KEPT = {
  /** How long a picture's address is good for, and how long a page that gave none is left alone. */
  hereMs: 30 * DAY_MS,
  noneMs: 3 * DAY_MS,
  /** The most pages remembered (the ones asked about last). */
  most: 800,
  /** The most pages read at once, and in an hour: the addresses come from people's phones, so nobody can have this computer fetch the web for them. */
  atOnce: 6,
  anHour: 240,
} as const;

interface Kept {
  image: string | null;
  at: number;
}

/** What a site calls the one picture it puts on every page it has no picture for ("og-image.png"): one of the first, and nothing but words from either. */
const SHARED = new Set(["og", "opengraph", "social", "share", "sharing", "facebook", "twitter", "fb"]);
const PLAIN = new Set(["open", "graph", "image", "img", "card", "preview", "thumb", "thumbnail", "banner", "media", "meta", "site", "large", "wide", "png", "jpg", "jpeg", "webp", "avif"]);
function siteCard(name: string): boolean {
  const words = name.split(/[^a-z0-9]+/).filter(Boolean);
  return words.some((w) => SHARED.has(w)) && words.every((w) => SHARED.has(w) || PLAIN.has(w) || /^\d+(x\d+)?$|^[0-9a-f]{6,}$/.test(w));
}

/** Whether a picture shows something of the story: not the site's logo, stand-in, or one card for every page, and a kind the iPhone draws as a photo. */
export function isPhoto(image: string): boolean {
  const url = publicHttps(image);
  if (!url) return false;
  // Only the file's own name says what it is: news sites' picture servers have "/default/" in every address, and the picture's own in a parameter.
  const names = [url.pathname, ...["url", "src", "image"].flatMap((k) => url.searchParams.get(k) ?? [])].map((path) => path.split(/[?#]/)[0]!.split("/").filter(Boolean).at(-1)?.toLowerCase() ?? "");
  return !names.some((name) => siteCard(name) || /\.(svg|gif|ico)$/.test(name) || /(^|[_.-])(logos?|default|placeholder|fallback|favicon|icons?|avatar|generic|blank|spacer)([_.-]|$)/.test(name));
}

export interface PicturesDeps {
  dataDir: string;
  /** Reads a page's own picture (analysis/thumbs.ts); null where real pages aren't read: demo mode, tests. */
  pageImage: ((page: string) => Promise<string | null>) | null;
  log: (message: string) => void;
  now?: () => number;
}

export class TrooliesPictures {
  private readonly file: string;
  private kept = new Map<string, Kept>();
  private loaded: Promise<void> | null = null;
  private writing: Promise<void> = Promise.resolve();
  private reading = new Map<string, Promise<string | null>>();
  private busy = 0;
  private waiting: (() => void)[] = [];
  private hour = { from: 0, read: 0 };

  constructor(private deps: PicturesDeps) {
    this.file = join(deps.dataDir, "troolies-pictures.json");
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now();
  }

  private load(): Promise<void> {
    this.loaded ??= (async () => {
      try {
        const all = JSON.parse(await readFile(this.file, "utf8")) as Record<string, Kept> | null;
        for (const [page, k] of Object.entries(all ?? {})) if (typeof k?.at === "number") this.kept.set(page, { image: typeof k.image === "string" ? k.image : null, at: k.at });
      } catch {
        // None kept yet.
      }
    })();
    return this.loaded;
  }

  private write(): Promise<void> {
    this.writing = this.writing
      .then(async () => {
        await mkdir(dirname(this.file), { recursive: true });
        await writeFile(`${this.file}.tmp`, JSON.stringify(Object.fromEntries(this.kept)));
        await rename(`${this.file}.tmp`, this.file);
      })
      .catch((err) => this.deps.log(`[troonooz] Troolies' pictures could not be kept: ${(err as Error).message}`));
    return this.writing;
  }

  /** The address of the photo on a story's page, or null. Reads the page unless it did lately. */
  async get(address: string): Promise<string | null> {
    const page = publicHttps(address)?.toString();
    if (!page) return null;
    await this.load();
    const had = this.kept.get(page);
    if (had && this.now() - had.at < (had.image ? PICTURES_KEPT.hereMs : PICTURES_KEPT.noneMs)) return had.image;
    if (!this.deps.pageImage) return null;
    let one = this.reading.get(page);
    if (!one) {
      if (this.now() - this.hour.from >= 3_600_000) this.hour = { from: this.now(), read: 0 };
      if (++this.hour.read > PICTURES_KEPT.anHour) return had?.image ?? null;
      one = this.read(page).finally(() => this.reading.delete(page));
      this.reading.set(page, one);
    }
    // (A page that can't be read now keeps the picture it had.)
    return (await one) ?? had?.image ?? null;
  }

  private async read(page: string): Promise<string | null> {
    if (this.busy >= PICTURES_KEPT.atOnce) await new Promise<void>((go) => this.waiting.push(go));
    this.busy++;
    try {
      const found = await this.deps.pageImage!(page).catch(() => null);
      const image = found && isPhoto(found) ? found : null;
      const before = this.kept.get(page)?.image ?? null;
      // The newest last, so the ones let go are the ones nobody has asked about for longest.
      this.kept.delete(page);
      this.kept.set(page, { image: image ?? before, at: this.now() });
      for (const old of this.kept.keys()) {
        if (this.kept.size <= PICTURES_KEPT.most) break;
        this.kept.delete(old);
      }
      void this.write();
      return image;
    } finally {
      this.busy--;
      this.waiting.shift()?.();
    }
  }

  /** Waits for what's being written (for tests). */
  async settled(): Promise<void> {
    await Promise.all(this.reading.values());
    await this.writing;
  }
}
