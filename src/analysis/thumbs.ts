/**
 * A small picture of each product on the Similar Products list (the owner asked for thumbnails in
 * December 2026). Web search results carry no pictures, so troonooz reads the preview picture each
 * product's own page names for itself: its og:image or twitter:image, or the image in its product
 * data, the picture a link preview shows. Only pages the searches surfaced are read (a product
 * whose page didn't come up has none), only over https, only on public sites, only the top of the
 * page, and for a few seconds at most. The iPhone loads the picture itself; troonooz keeps only its
 * address. A page that won't say leaves its product without one, and the app shows its initial.
 */
import type { FoundProduct } from "./finds.js";

export type FetchLike = (url: string | URL, init?: RequestInit) => Promise<Response>;

const TIMEOUT_MS = 5000;
/** Preview pictures are named near the top of a page: this much is plenty. */
const MAX_BYTES = 512 * 1024;
const MAX_HOPS = 3;
const AGENT = "Mozilla/5.0 (compatible; troonooz link preview)";

/** A page or picture address troonooz may use: https, on a public site (not a bare address, this computer, or a home network). */
export function publicHttps(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host.includes(".") || host.includes(":") || host.startsWith("[") || /^[\d.]+$/.test(host)) return null;
  if (/(^|\.)(localhost|local|lan|home|internal|intranet|corp|home\.arpa|ts\.net)$/.test(host)) return null;
  return url;
}

const ENTITIES: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" };
/** An attribute's text as written: by name, or by number ("&#038;", as WordPress writes the "&" in a picture's address). */
const decode = (s: string) =>
  s.replace(/&(?:(amp|quot|apos|lt|gt)|#0*(\d{1,6})|#[xX]0*([0-9a-fA-F]{1,5}));/g, (as, name?: string, dec?: string, hex?: string) => {
    const code = dec ? Number(dec) : hex ? parseInt(hex, 16) : 0;
    return name ? (ENTITIES[name] ?? as) : code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : as;
  });

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-zA-Z_:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
    out[m[1]!.toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return out;
}

/** The picture address, made absolute and https (pictures served over plain http are usually there over https too). */
function pictureUrl(raw: string, base: string): string | null {
  const s = raw.trim();
  if (!s || s.startsWith("data:") || s.length > 1500) return null;
  let abs: string;
  try {
    abs = new URL(s, base).toString();
  } catch {
    return null;
  }
  return publicHttps(abs.replace(/^http:\/\//i, "https://"))?.toString() ?? null;
}

/** The preview picture a page names for itself, from the top of its HTML: og:image first, then twitter:image, then its product data. */
export function imageFromHtml(html: string, base: string): string | null {
  const found: Record<string, string> = {};
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    const key = (a.property ?? a.name ?? a.itemprop ?? "").toLowerCase();
    if (key && a.content && !(key in found)) found[key] = a.content;
  }
  for (const key of ["og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src", "image", "thumbnailurl"]) {
    const url = found[key] ? pictureUrl(found[key]!, base) : null;
    if (url) return url;
  }
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    if ((a.rel ?? "").toLowerCase() === "image_src" && a.href) {
      const url = pictureUrl(a.href, base);
      if (url) return url;
    }
  }
  for (const m of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    const img = /"image"\s*:\s*(?:\[\s*)?(?:\{[^{}]*?"(?:url|contentUrl)"\s*:\s*)?"([^"]+)"/.exec(m[1] ?? "");
    const url = img ? pictureUrl(img[1]!.replace(/\\\//g, "/"), base) : null;
    if (url) return url;
  }
  return null;
}

/** `p`, or a rejection as soon as `signal` aborts (in case whatever made `p` doesn't listen). */
function abortable<T>(p: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(signal.reason);
    signal.addEventListener("abort", stop, { once: true });
    p.then(
      (v) => {
        signal.removeEventListener("abort", stop);
        resolve(v);
      },
      (e) => {
        signal.removeEventListener("abort", stop);
        reject(e);
      },
    );
  });
}

/** Reads the start of a page, up to its </head> or MAX_BYTES. */
async function readTop(res: Response): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let html = "";
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      html += decoder.decode(value, { stream: true });
      if (bytes >= MAX_BYTES || /<\/head>/i.test(html)) break;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return html;
}

/** The preview picture of one page, or null (not a public https page, too slow, not HTML, or it names none). */
export async function pageImage(page: string, opts: { fetch?: FetchLike; timeoutMs?: number; signal?: AbortSignal } = {}): Promise<string | null> {
  const fetchImpl = opts.fetch ?? (fetch as FetchLike);
  const timeout = AbortSignal.timeout(opts.timeoutMs ?? TIMEOUT_MS);
  const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;
  let url = publicHttps(page);
  try {
    // Redirects are followed by hand, so each hop is checked too.
    for (let hop = 0; url && hop <= MAX_HOPS; hop++) {
      const res = await abortable(fetchImpl(url, { redirect: "manual", signal, headers: { "user-agent": AGENT, accept: "text/html,application/xhtml+xml" } }), signal);
      if (res.status >= 300 && res.status < 400) {
        const to = res.headers.get("location");
        await res.body?.cancel().catch(() => {});
        url = to ? publicHttps(new URL(to, url).toString()) : null;
        continue;
      }
      if (!res.ok || !/html/i.test(res.headers.get("content-type") ?? "")) {
        await res.body?.cancel().catch(() => {});
        return null;
      }
      return imageFromHtml(await abortable(readTop(res), signal), url.toString());
    }
  } catch {
    // Too slow, refused, or unreachable: no picture.
  }
  return null;
}

export type AddImages = (products: FoundProduct[], signal?: AbortSignal) => Promise<FoundProduct[]>;

/** Each product with its page's preview picture (null when it has none), all read at once. */
export const pageImages: AddImages = async (products, signal) =>
  Promise.all(products.map(async (p) => ({ ...p, image: p.link === "page" ? await pageImage(p.url, { signal }) : null })));

/** For tests and demo mode: no pictures. */
export const noImages: AddImages = async (products) => products.map((p) => ({ ...p, image: p.image ?? null }));
