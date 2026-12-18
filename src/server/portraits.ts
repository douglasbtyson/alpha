/**
 * Makes and keeps each review's portrait: the upright picture of its subject at the top left of its
 * screen (the owner asked for it in December 2026; see analysis/portrait.ts for how one is chosen).
 * As a review finishes, the screenshot is cropped to the subject at once, so the review opens with a
 * portrait; then, in the background, the product's or post's own page is asked for its picture,
 * which takes the portrait's place when it has one. A review from before portraits gets one the
 * first time it's asked for, from the screenshot troonooz kept.
 */
import { boxFrom, fetchPicture, picturePortrait, screenshotPortrait } from "../analysis/portrait.js";
import { sellsSomething } from "../analysis/schema.js";
import { pageImage } from "../analysis/thumbs.js";
import type { AnalysisRecord, ReportStore } from "./store.js";

/** How troonooz gets a page's own picture: the address the page names, and the picture at an address. */
export interface PagePictures {
  pageImage(page: string): Promise<string | null>;
  fetchPicture(address: string): Promise<Buffer | null>;
}

/** Reading real pages (index.ts passes this; without it, portraits come from the screenshot only). */
export const livePictures: PagePictures = { pageImage: (page) => pageImage(page), fetchPicture: (address) => fetchPicture(address) };

/**
 * The page whose own picture best shows the review's subject: where the product is sold (kept in
 * the report only when the research surfaced it), or the page the review was made from (a link, or
 * the browser extension). A screenshot of a post names no page of its own.
 */
export function portraitPage(rec: Pick<AnalysisRecord, "report" | "input">): string | null {
  const product = sellsSomething(rec.report) ? (rec.report.product_page ?? "").trim() : "";
  return product || rec.input.page?.url || null;
}

export class Portraits {
  private making = new Map<string, Promise<Buffer | null>>();

  constructor(
    private store: ReportStore,
    private pictures: PagePictures | null,
    private log: (message: string) => void,
  ) {}

  /** As a review finishes: its portrait from the screenshot, cropped to where the report says its subject is. */
  async fromScreenshot(rec: AnalysisRecord, shot: Buffer | null): Promise<AnalysisRecord> {
    if (!shot) return rec;
    try {
      const jpeg = await screenshotPortrait(shot, boxFrom(rec.report.portrait));
      await this.store.savePortrait(rec.id, jpeg);
      return (await this.store.update(rec.id, (r) => void (r.portrait = { source: "screenshot", v: (r.portrait?.v ?? 0) + 1 }))) ?? rec;
    } catch (err) {
      this.log(`[troonooz] ${rec.id} portrait from the screenshot failed: ${(err as Error).message}`);
      return rec;
    }
  }

  /** In the background: the product's or post's own page's picture, in place of the screenshot's, when it has one. */
  async fromPage(rec: AnalysisRecord): Promise<void> {
    const page = this.pictures && !rec.demo && !rec.pictures_removed ? portraitPage(rec) : null;
    if (!page || !this.pictures) return;
    try {
      const address = await this.pictures.pageImage(page);
      const picture = address ? await this.pictures.fetchPicture(address) : null;
      const jpeg = picture ? await picturePortrait(picture) : null;
      if (!jpeg) return;
      await this.store.savePortrait(rec.id, jpeg);
      await this.store.update(rec.id, (r) => void (r.portrait = { source: "page", v: (r.portrait?.v ?? 0) + 1, page }));
    } catch (err) {
      this.log(`[troonooz] ${rec.id} portrait from ${page} failed: ${(err as Error).message}`);
    }
  }

  /** A review's portrait: the one kept, or, for a review from before portraits, one made now from its screenshot. */
  async get(id: string): Promise<Buffer | null> {
    const kept = await this.store.portrait(id);
    if (kept) return kept;
    const running = this.making.get(id);
    if (running) return running;
    const work = (async () => {
      const rec = await this.store.get(id);
      if (!rec || rec.pictures_removed) return null;
      // The screenshot troonooz kept; for a review from before it kept them (or of a video), its small picture.
      const small = /^data:image\/[a-z]+;base64,(.+)$/.exec(rec.input.thumbnails.find((t) => t.dataUrl)?.dataUrl ?? "");
      const shot = (await this.store.original(id))?.buffer ?? (small ? Buffer.from(small[1]!, "base64") : null);
      if (!shot) return null;
      await this.fromScreenshot(rec, shot);
      return this.store.portrait(id);
    })().finally(() => this.making.delete(id));
    this.making.set(id, work);
    return work;
  }
}
