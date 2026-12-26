/**
 * Keeps this week's stories for Troolies, the game in the iPhone app (see analysis/troolies.ts; the
 * owner asked for the game in December 2026), and finds more when it's time. They're shared by
 * everyone on this troonooz, and found only for people who play: when the game is opened, and also
 * when HQ is, for the few days after someone played, so the day's new stories are ready before the
 * game is. At most one look-up every TROONOOZ_TROOLIES_HOURS (20 by default, so playing at about the
 * same time each day always finds new ones; 0 turns it off), whether or not it finds anything that
 * holds up; one that fails is tried again sooner, each time after a longer wait. A look-up costs up to
 * about 13 cents, nearly all of it web searches. About every other day it writes a Big One too, the
 * three-question story a flight ends on. The stories stay in the game for nine days, the newest first.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Streamer } from "../analysis/analyzer.js";
import { demoWeek, findWeek, namesOf, type Week, type WeekBoss, type WeekClaim, type WeekTrio } from "../analysis/troolies.js";
import type { Config } from "../config.js";

const DAY_MS = 86_400_000;

export const TROOLIES_KEPT = {
  /** How long a story stays "this week's". */
  storyMs: 9 * DAY_MS,
  /** How long someone counts as playing: HQ opening finds new stories only while someone does. */
  playingMs: 3 * DAY_MS,
  /** After a look-up fails (Claude can't be reached, say) the next waits this long; after each more in a row, twice as long, up to TROONOOZ_TROOLIES_HOURS. */
  retryMs: 30 * 60_000,
  /** The most stories of each kind at once (the newest). */
  claims: 40,
  trios: 12,
  bosses: 6,
  /** A Big One is written when the newest is older than this: every other day, for somebody who plays at about the same time each day. */
  bossMs: 40 * 3_600_000,
  /** How many past stories Claude is told not to repeat, the ones that didn't hold up included. */
  past: 90,
} as const;

type Added = { added_at: string };

interface Kept {
  claims: (WeekClaim & Added)[];
  trios: (WeekTrio & Added)[];
  bosses: (WeekBoss & Added)[];
  /** When the last look-up that added something finished. */
  found_at: string | null;
  /** When the last look-up started, whatever came of it, and how many in a row have failed: kept, so a restart doesn't pay for another. */
  looked_at: string | null;
  failures: number;
  /** When someone last opened the game. */
  played_at: string | null;
  /** What the game has had lately and what didn't hold up, newest first, so nothing comes around again. */
  past: string[];
}

const NONE: Kept = { claims: [], trios: [], bosses: [], found_at: null, looked_at: null, failures: 0, played_at: null, past: [] };

/** What the app gets. */
export interface TrooliesView {
  stories: Week;
  found_at: string | null;
  /** New ones are being found now: the app asks again in a moment. */
  finding: boolean;
}

export interface TrooliesDeps {
  config: Config;
  streamer: Streamer | null;
  log: (message: string) => void;
  now?: () => number;
}

export class TrooliesKeeper {
  private readonly file: string;
  private kept: Kept = NONE;
  private loaded: Promise<void> | null = null;
  private writing: Promise<void> = Promise.resolve();
  private finding: Promise<void> | null = null;

  constructor(private deps: TrooliesDeps) {
    this.file = join(deps.config.dataDir, "troolies.json");
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now();
  }

  private load(): Promise<void> {
    this.loaded ??= (async () => {
      try {
        const d = JSON.parse(await readFile(this.file, "utf8")) as Partial<Kept> | null;
        const list = <T>(l: unknown) => (Array.isArray(l) ? (l as T[]) : []);
        if (d && typeof d === "object") this.kept = { claims: list(d.claims), trios: list(d.trios), bosses: list(d.bosses), found_at: d.found_at ?? null, looked_at: d.looked_at ?? null, failures: Number(d.failures) || 0, played_at: d.played_at ?? null, past: list(d.past) };
      } catch {
        // Nothing kept yet.
      }
    })();
    return this.loaded;
  }

  private write(): Promise<void> {
    this.writing = this.writing
      .then(async () => {
        await mkdir(dirname(this.file), { recursive: true });
        await writeFile(`${this.file}.tmp`, JSON.stringify(this.kept));
        await rename(`${this.file}.tmp`, this.file);
      })
      .catch((err) => this.deps.log(`[troonooz] Troolies' stories could not be kept: ${(err as Error).message}`));
    return this.writing;
  }

  private canFind(): boolean {
    return this.deps.config.trooliesHours > 0 && Boolean(this.deps.streamer || this.deps.config.demo);
  }

  /** The game was opened: the stories as kept, with a look-up started in the background if it's time for one. */
  async get(): Promise<TrooliesView> {
    await this.load();
    const played = this.kept.played_at ? Date.parse(this.kept.played_at) : 0;
    // (Noted at most once an hour: it only has to say that someone plays.)
    if (this.now() - played > 3_600_000) {
      this.kept = { ...this.kept, played_at: new Date(this.now()).toISOString() };
      void this.write();
    }
    this.lookIfDue();
    return this.view();
  }

  /** troonooz was opened: if someone has played lately, the day's new stories are found now, so they're ready when the game is. */
  async wake(): Promise<void> {
    await this.load();
    if (this.kept.played_at && this.now() - Date.parse(this.kept.played_at) < TROOLIES_KEPT.playingMs) this.lookIfDue();
  }

  private view(): TrooliesView {
    const recent = <T extends Added>(list: T[]) => list.filter((s) => this.now() - Date.parse(s.added_at) < TROOLIES_KEPT.storyMs);
    return { stories: { claims: recent(this.kept.claims), trios: recent(this.kept.trios), bosses: recent(this.kept.bosses) }, found_at: this.kept.found_at, finding: this.finding !== null };
  }

  private lookIfDue(): void {
    if (!this.canFind() || this.finding) return;
    const { looked_at, failures } = this.kept;
    const most = this.deps.config.trooliesHours * 3_600_000;
    const wait = failures ? Math.min(most, TROOLIES_KEPT.retryMs * 2 ** (failures - 1)) : most;
    if (looked_at && this.now() - Date.parse(looked_at) < wait) return;
    this.finding = this.look().finally(() => (this.finding = null));
  }

  private async look(): Promise<void> {
    const started = this.now();
    // Counted as a failure until it has an answer, and kept before it's paid for: should the server stop partway, it isn't done over at once.
    this.kept = { ...this.kept, looked_at: new Date(started).toISOString(), failures: this.kept.failures + 1 };
    void this.write();
    try {
      let week: Week;
      let rejected: string[] = [];
      if (this.deps.config.demo || !this.deps.streamer) week = demoWeek(new Date(started).toISOString().slice(0, 10));
      else {
        const newest = this.kept.bosses[0];
        const boss = !newest || started - Date.parse(newest.added_at) >= TROOLIES_KEPT.bossMs;
        const found = await findWeek(this.deps.config, this.deps.streamer, this.kept.past, new Date(started), { boss });
        week = found.week;
        rejected = found.rejected;
        this.deps.log(
          `[troonooz] Troolies: ${week.claims.length} new statements and ${week.trios.length} trios${boss ? `, and ${week.bosses.length ? `a Big One ("${week.bosses[0]!.title}")` : "no Big One"},` : ""} in ${((this.now() - started) / 1000).toFixed(1)}s (${found.searches} searches)` +
            (found.dropped.length ? `; left out: ${found.dropped.join("; ")}` : "") +
            (found.unread ? `; what they tell couldn't be read against its pages: ${found.unread}` : ""),
        );
      }
      const added_at = new Date(this.now()).toISOString();
      const join = <T extends { id: string } & Added>(fresh: T[], old: T[], most: number) => [...fresh, ...old.filter((o) => !fresh.some((f) => f.id === o.id))].slice(0, most);
      this.kept = {
        ...this.kept,
        claims: join(week.claims.map((s) => ({ ...s, added_at })), this.kept.claims, TROOLIES_KEPT.claims),
        trios: join(week.trios.map((s) => ({ ...s, added_at })), this.kept.trios, TROOLIES_KEPT.trios),
        bosses: join(week.bosses.map((s) => ({ ...s, added_at })), this.kept.bosses, TROOLIES_KEPT.bosses),
        found_at: week.claims.length + week.trios.length + week.bosses.length ? added_at : this.kept.found_at,
        failures: 0,
        // What didn't hold up isn't tried again either.
        past: [...namesOf(week), ...rejected, ...this.kept.past].slice(0, TROOLIES_KEPT.past),
      };
      await this.write();
    } catch (err) {
      this.deps.log(`[troonooz] Finding this week's stories for Troolies failed: ${(err as Error).message}`);
    }
  }

  /** Waits for the look-up running now, if one is (for tests). */
  async settled(): Promise<void> {
    await this.finding;
    await this.writing;
  }
}
