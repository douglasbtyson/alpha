import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isPhoto, PICTURES_KEPT, TrooliesPictures } from "../src/server/troolies-pictures.js";

const DAY = 86_400_000;
const PAGE = "https://www.example-news.com/2026/raccoon";
const PHOTO = "https://media.example-news.com/raccoon-1200.jpg";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "troonooz-pictures-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** A finder whose pages answer with `pages`, that notes each one it reads. */
function finder(pages: Record<string, string | null>, clock = { at: Date.parse("2026-12-24T12:00:00Z") }) {
  const read: string[] = [];
  const make = () =>
    new TrooliesPictures({
      dataDir: dir,
      log: () => {},
      now: () => clock.at,
      pageImage: async (page) => {
        read.push(page);
        return pages[page] ?? null;
      },
    });
  return { read, clock, make };
}

describe("the real pictures on Troolies' answer cards", () => {
  it("reads a page once, keeps its picture through a restart, and looks again after a month", async () => {
    const { read, clock, make } = finder({ [PAGE]: PHOTO });
    const first = make();
    expect(await first.get(PAGE)).toBe(PHOTO);
    expect(await first.get(PAGE)).toBe(PHOTO);
    await first.settled();
    const second = make();
    expect(await second.get(PAGE)).toBe(PHOTO);
    expect(read).toEqual([PAGE]);
    clock.at += PICTURES_KEPT.hereMs + 1;
    expect(await second.get(PAGE)).toBe(PHOTO);
    expect(read).toHaveLength(2);
    await second.settled();
  });

  it("leaves a page without a picture alone for a few days, then tries again, and never loses one it had", async () => {
    const pages: Record<string, string | null> = { [PAGE]: null };
    const { read, clock, make } = finder(pages);
    const p = make();
    expect(await p.get(PAGE)).toBeNull();
    clock.at += DAY;
    expect(await p.get(PAGE)).toBeNull();
    expect(read).toHaveLength(1);
    pages[PAGE] = PHOTO;
    clock.at += PICTURES_KEPT.noneMs;
    expect(await p.get(PAGE)).toBe(PHOTO);
    pages[PAGE] = null;
    clock.at += PICTURES_KEPT.hereMs + 1;
    expect(await p.get(PAGE)).toBe(PHOTO);
    await p.settled();
  });

  it("asks a page once however many want it at the same time, and reads only a few pages at once", async () => {
    let now = 0;
    let most = 0;
    const read: string[] = [];
    const p = new TrooliesPictures({
      dataDir: dir,
      log: () => {},
      pageImage: async (page) => {
        read.push(page);
        most = Math.max(most, ++now);
        await new Promise((resolve) => setTimeout(resolve, 4));
        now--;
        return PHOTO;
      },
    });
    const pages = Array.from({ length: 20 }, (_, i) => `${PAGE}/${i}`);
    const got = await Promise.all([...pages, ...pages].map((page) => p.get(page)));
    expect(got.every((x) => x === PHOTO)).toBe(true);
    expect(read).toHaveLength(20);
    expect(most).toBe(PICTURES_KEPT.atOnce);
    await p.settled();
  });

  it("reads only so many pages in an hour", async () => {
    const { read, clock, make } = finder({});
    const p = make();
    const ask = (from: number, n: number) => Promise.all(Array.from({ length: n }, (_, i) => p.get(`${PAGE}/${from + i}`)));
    await ask(0, PICTURES_KEPT.anHour + 25);
    expect(read).toHaveLength(PICTURES_KEPT.anHour);
    clock.at += 3_600_000;
    await ask(1000, 3);
    expect(read).toHaveLength(PICTURES_KEPT.anHour + 3);
    await p.settled();
  });

  it("only reads public https pages, and only takes what looks like a photo", async () => {
    const { read, make } = finder({ [PAGE]: "https://www.example-news.com/assets/site-logo.png" });
    const p = make();
    for (const bad of ["", "nonsense", "http://example.com/a", "https://localhost/a", "https://192.168.1.4/a", "https://box.tailc6064a.ts.net/a", "file:///etc/passwd"]) expect(await p.get(bad)).toBeNull();
    expect(read).toEqual([]);
    expect(await p.get(PAGE)).toBeNull();
    expect(read).toEqual([PAGE]);
    await p.settled();

    expect(isPhoto(PHOTO)).toBe(true);
    expect(isPhoto("https://upload.wikimedia.org/wikipedia/commons/9/9a/Cher_Ami_cropped.jpg")).toBe(true);
    // News sites' picture servers: "default" is part of every address, and the picture's own is in a parameter.
    expect(isPhoto("https://npr.brightspotcdn.com/dims3/default/strip/false/crop/3000x2000/format/jpeg/?url=http%3A%2F%2Fnpr-brightspot.s3.amazonaws.com%2Fraccoon.jpg")).toBe(true);
    expect(isPhoto("https://dims.apnews.com/dims4/default/12ab/strip/true/format/jpg/?url=https%3A%2F%2Fassets.apnews.com%2Fap-logo.png")).toBe(false);
    expect(isPhoto("https://example.org/img/logo.svg")).toBe(false);
    expect(isPhoto("https://example.org/social/default.jpg")).toBe(false);
    expect(isPhoto("https://example.org/iconic-photo.jpg")).toBe(true);
    expect(isPhoto("https://example.org/100%.jpg")).toBe(true);
    expect(isPhoto("http://example.org/a.jpg")).toBe(false);
    // One card for every page a site has no picture for, by what sites call it.
    for (const name of ["og-image.png", "og-card.00947198.webp", "opengraph-image-1a2b3c.png", "social_share.jpg", "twitter-card-1200x630.png", "og.png", "share.jpg"]) expect([name, isPhoto(`https://example.org/static/${name}`)]).toEqual([name, false]);
    for (const name of ["raccoon-og-image.jpg", "social-distancing.jpg", "shared-bike.jpg", "raccoon-facebookJumbo.jpg", "5000.jpg", "image-1.jpg", "3f2a9c81d04e.jpg"]) expect([name, isPhoto(`https://example.org/static/${name}`)]).toEqual([name, true]);
  });
});
