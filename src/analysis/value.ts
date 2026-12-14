/**
 * AI Value: a 1-10 score for how much a product gives you for its price, compared with the other
 * products in the same list (the reviewed product and its similar products). The owner asked for it
 * in December 2026, for the Similar Products table.
 *
 * It weighs what the product is worth against what it costs:
 *  - Worth (60%): troonooz's quality judgment (1-5: materials, build, brand reputation, from what the
 *    research found) and what buyers say (the star rating, pulled toward an average 4 stars when it
 *    has few reviews, so 5 stars from 3 reviews doesn't beat 4.6 from 2,000). Whichever is unknown
 *    is left out; with neither, worth is middling.
 *  - Price (40%): against the middle price of the list (in the list's main currency). Half the
 *    middle price scores high, double it low; no price, or another currency, is middling.
 * Then 1 + 9 × the result, rounded: 10 is great value, 1 poor. It's relative: the same product can
 * score differently in a list of cheaper or dearer ones.
 */

export interface ValueInput {
  /** The price as a number, in `currency`; null when unknown. */
  price_value: number | null;
  currency: string | null;
  /** Average star rating, 0-5. */
  rating: number | null;
  /** How many reviews the rating is from. */
  reviews: number | null;
  /** troonooz's judgment of its quality, 1-5. */
  quality: number | null;
}

/** The rating every product is pulled toward, and how many reviews that pull is worth. */
const PRIOR_STARS = 4;
const PRIOR_REVIEWS = 20;
const WORTH_WEIGHT = 0.6;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The middle value (the average of the two middle ones for an even count). */
function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** The most common currency among the priced products. */
function mainCurrency(items: ValueInput[]): string | null {
  const counts = new Map<string, number>();
  for (const i of items) {
    if (i.price_value === null || !(i.price_value > 0)) continue;
    const cur = (i.currency ?? "").toUpperCase();
    counts.set(cur, (counts.get(cur) ?? 0) + 1);
  }
  let best: string | null = null;
  let most = 0;
  for (const [cur, n] of counts) if (n > most) [best, most] = [cur, n];
  return best;
}

/** What it's worth, 0-1, from quality and buyers' ratings (0.5 when neither is known). */
export function worthOf(i: ValueInput): number {
  const parts: Array<[number, number]> = [];
  if (i.quality !== null && Number.isFinite(i.quality)) parts.push([(clamp(i.quality, 1, 5) - 1) / 4, 0.55]);
  if (i.rating !== null && Number.isFinite(i.rating) && i.rating > 0) {
    const n = i.reviews !== null && i.reviews > 0 ? i.reviews : 0;
    const stars = (clamp(i.rating, 0, 5) * n + PRIOR_STARS * PRIOR_REVIEWS) / (n + PRIOR_REVIEWS);
    // 3 stars or under is poor, 5 is the best there is.
    parts.push([clamp((stars - 3) / 2, 0, 1), 0.45]);
  }
  if (!parts.length) return 0.5;
  const weight = parts.reduce((s, [, w]) => s + w, 0);
  return parts.reduce((s, [v, w]) => s + v * w, 0) / weight;
}

/** How its price compares with the middle of the list, 0-1 (0.5 when it can't be compared). */
export function priceStanding(price: number | null, middle: number | null): number {
  if (price === null || middle === null || !(price > 0) || !(middle > 0)) return 0.5;
  // Half the middle price: about 0.88; double it: about 0.12.
  return 0.5 + 0.5 * Math.tanh(Math.log(middle / price) / Math.LN2);
}

/** AI Value for each product, 1-10, in the same order. */
export function aiValues(items: ValueInput[]): number[] {
  const currency = mainCurrency(items);
  const sameCurrency = (i: ValueInput) => i.price_value !== null && i.price_value > 0 && (i.currency ?? "").toUpperCase() === currency;
  const middle = median(items.filter(sameCurrency).map((i) => i.price_value!));
  return items.map((i) => {
    const price = sameCurrency(i) ? priceStanding(i.price_value, middle) : 0.5;
    const value = WORTH_WEIGHT * worthOf(i) + (1 - WORTH_WEIGHT) * price;
    return clamp(Math.round(1 + 9 * value), 1, 10);
  });
}
