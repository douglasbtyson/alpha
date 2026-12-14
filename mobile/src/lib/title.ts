/**
 * A review's title, at the top of its tree: a short name for what it's about, like a newspaper
 * headline, in Title Case: "Dallas Airport iPad Theft", "Shark on Flooded I-95", "90%-Off Designer
 * Handbags". Never the kind of thing ("Post: …", "Ad: …"; the owner asked for this in December 2026)
 * and never where it was seen ("Facebook post …"). Reports ask for this; titleOf turns older titles
 * ("Facebook post: shark on a flooded I-95") and any that slip through into the same form. No React
 * Native imports, so it is unit-tested.
 */

/** What a title calls each kind of content a report names (the report's content.type). */
export const KIND_OF_TYPE: Record<string, string> = {
  social_post: "Post",
  news_article: "Article",
  advertisement: "Ad",
  marketplace_listing: "Product",
  online_store: "Vendor",
  web_page: "Website",
  image: "Image",
  video: "Video",
  message: "Message",
  other: "",
};

/** Words for kinds of thing, and what a title calls them. */
const KIND_WORDS: Record<string, string> = {};
const kind = (name: string, words: string) => words.split(" ").forEach((w) => (KIND_WORDS[w] = name));
kind("Ad", "ad ads advert adverts advertisement advertisements commercial commercials promo promos promotion promotions sponsored promoted");
kind("Article", "article articles news story stories headline headlines op-ed op-eds column columns blog blogs");
kind("Product", "product products listing listings item items");
kind("Vendor", "store stores shop shops seller sellers vendor vendors retailer retailers merchant merchants boutique boutiques storefront shopping");
kind("Event", "event events concert concerts festival festivals webinar webinars meetup meetups rally rallies fundraiser fundraisers");
kind("Video", "video videos reel reels clip clips short shorts livestream livestreams");
kind("Image", "image images photo photos picture pictures pic pics meme memes graphic graphics infographic infographics");
kind("Email", "email emails e-mail e-mails");
kind("Message", "message messages text texts sms dm dms chat chats conversation conversations voicemail voicemails");
kind("Website", "website websites site sites webpage webpages page pages app apps link links");
kind("Post", "post posts tweet tweets thread threads comment comments status caption captions");
kind("Claim", "claim claims quote quotes rumor rumors");
kind("Review", "review reviews testimonial testimonials");

/** Words that only say where something sits ("product page", "event post"): another kind word in the name wins. */
const WEAK = new Set("post posts page pages site sites website websites webpage webpages app apps link links".split(" "));
/** Words that only describe a kind ("social media post", "viral video"), and little words around them. */
const MODIFIERS = new Set(
  "social media online short private direct group viral web marketplace news chat text video photo sponsored paid free fake old new recent suspicious local official unofficial anonymous edited doctored ai-generated deepfake breaking trending popular a an the on from via in".split(
    " ",
  ),
);

/** Sites, apps and outlets a title shouldn't name as where something was seen. */
const SOURCES = [
  "facebook marketplace", "facebook messenger", "facebook", "fb", "instagram", "insta", "ig", "tiktok", "youtube shorts", "youtube",
  "twitter", "x", "reddit", "linkedin", "snapchat", "pinterest", "whatsapp", "telegram", "messenger", "imessage", "wechat", "discord",
  "tumblr", "bluesky", "mastodon", "truth social", "nextdoor", "quora", "substack", "amazon", "ebay", "etsy", "temu", "shein",
  "aliexpress", "alibaba", "craigslist", "walmart", "shopify", "google", "gmail", "outlook", "yahoo", "cnn", "bbc", "fox news", "msnbc",
  "nbc", "cbs", "npr", "reuters", "associated press", "new york times", "nytimes", "washington post", "wall street journal", "wsj",
  "daily mail", "buzzfeed", "huffpost", "forbes", "bloomberg", "usa today", "the guardian",
];

/** After the kind ("Ad for …", "Post showing …"): words to leave out of the title. */
const DROP = new Set("for about on of showing depicting featuring regarding re selling promoting advertising offering with titled called captioned that - – —".split(" "));
/** …and words that say what it does, to keep ("Post claiming …", "Message from …"). */
const KEEP = new Set("claiming saying says announcing warning urging asking linking from by telling promising alleging comparing mocking praising criticizing sharing quoting".split(" "));

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const capitalize = (s: string) => (s ? `${s[0]!.toUpperCase()}${s.slice(1)}` : s);
/** A word without the punctuation around it, in lowercase (kind words are plain English). */
const bare = (w: string) => w.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9-]+$/g, "");

/** Takes out the sites and apps something was seen on ("Facebook", "nytimes.com", and the report's own platform). */
function withoutSources(text: string, platform: string): string {
  let t = ` ${text} `;
  const names = [...SOURCES, ...(platform.trim() ? [platform.trim()] : [])].sort((a, b) => b.length - a.length);
  for (const n of names) t = t.replace(new RegExp(`(^|[\\s(\\["'“‘])${escape(n)}(?:'s|’s)?(?=$|[\\s)\\]"'”’,.:;!?])`, "gi"), "$1");
  t = t.replace(/(^|\s)[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|co|io|news|shop|store|us|uk|info|biz|tv|me|app)(?=$|[\s,.:;!?)])/gi, "$1");
  t = t.replace(/\s+/g, " ").trim();
  return t.replace(/^(?:an?|the)\s+/i, "").replace(/\s+(?:on|from|via|in|at)$/i, "").trim();
}

/** What a title calls the thing named by `head` ("Facebook post" → "Post", "Sponsored Instagram reel" → "Ad"), or "". */
function kindOf(head: string, platform: string): string {
  const rest = withoutSources(head, platform);
  const words = rest.split(/[\s/]+/).map(bare).filter(Boolean);
  if (words.some((w) => KIND_WORDS[w] === "Ad")) return "Ad";
  let weak = "";
  for (let i = words.length - 1; i >= 0; i--) {
    const k = KIND_WORDS[words[i]!];
    if (!k) continue;
    if (!WEAK.has(words[i]!)) return k;
    weak ||= k;
  }
  if (weak) return weak;
  // A kind we don't know, like "Giveaway" or "Job offer": keep it, without the site it was on.
  return rest && rest.split(" ").length <= 3 ? capitalize(rest) : "";
}

/** What it is about, without where it was seen ("… on Facebook") or a leading "a". */
function topicOf(text: string, platform: string): string {
  let t = text.trim();
  const names = [...SOURCES, ...(platform.trim() ? [platform.trim()] : [])].map(escape).join("|");
  t = t.replace(new RegExp(`\\s*\\(?\\s*(?:(?:posted|shared|seen)\\s+)?(?:on|from|via)\\s+(?:${names})\\s*\\)?\\s*[.;,]?$`, "i"), "");
  t = t.replace(/[\s.;,]+$/, "").replace(/^(?:an?)\s+/, "");
  return t;
}

/** Little words a title keeps in lowercase, unless they start or end it. */
const SMALL = new Set("a an the and but or nor for so yet as at by in of off on onto per to up via vs vs. from with into than".split(" "));

/** A web address, kept as written ("luxebagsoutlet.shop"). */
const DOMAIN = /^[("“‘']?(?=[\w-]*[a-z])[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}[)"”’',.:;!?]*$/i;

/** One word, or a part of a hyphenated one, with its first letter capitalized; "iPad" and "eBay" stay as they are. */
function capitalWord(w: string): string {
  const at = w.search(/[a-z]/i);
  if (at === -1 || /[A-Z]/.test(w.slice(at + 1))) return w;
  return `${w.slice(0, at)}${w[at]!.toUpperCase()}${w.slice(at + 1)}`;
}

/**
 * Title Case, as headlines use it: "shark on a flooded I-95" → "Shark on a Flooded I-95". Words in
 * capitals (DFW, I-95), with a capital inside (iPad, PayPal) and web addresses stay as they are.
 */
export function titleCase(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words
    .map((w, i) => {
      const letters = w.replace(/[^a-z]/gi, "");
      if (!letters || DOMAIN.test(w)) return w;
      if (letters.length >= 2 && letters === letters.toUpperCase()) return w;
      const first = i === 0 || /[:–—]$/.test(words[i - 1]!);
      const core = w.toLowerCase().replace(/^[^a-z]+/, "").replace(/[^a-z.]+$/, "");
      if (!first && i < words.length - 1 && SMALL.has(core)) return w.toLowerCase();
      return w.split("-").map(capitalWord).join("-");
    })
    .join(" ");
}

/**
 * The title from what kind of thing it is and what it's about: just what it's about, in Title Case.
 * When the title says what the thing does ("Video claiming the moon landing was faked"), the kind
 * stays in front, so it doesn't read as if it were true.
 */
const join = (k: string, topic: string) => {
  if (!topic) return k;
  const says = KEEP.has(bare(topic.split(" ")[0] ?? ""));
  return titleCase(says && k ? `${k} ${topic}` : topic);
};

/**
 * The title for what was reviewed: what it is about, in Title Case ("Shark on a Flooded I-95").
 * `subject` is the report's own title (or a description), and `content` its content type and
 * platform, when known. Only when nothing else is known is it the kind of thing ("Post").
 */
export function titleOf(subject: string, content: { type?: string; platform?: string } = {}): string {
  const s = subject.trim().replace(/\s+/g, " ");
  if (!s) return "";
  const platform = content.platform ?? "";
  const fallback = KIND_OF_TYPE[content.type ?? ""] ?? "";

  // "Facebook post: shark on a flooded I-95" → "Shark on a Flooded I-95".
  const colon = /^([^:]{1,40}):\s+(.+)$/.exec(s);
  if (colon && colon[1]!.split(" ").length <= 5) return join(kindOf(colon[1]!, platform) || fallback, topicOf(colon[2]!, platform));

  // "Instagram ad for 90%-off designer handbags" → "90%-Off Designer Handbags". Only when the
  // words before the kind just say where it was or what sort it is: in "Shark photo on I-95" the
  // shark is what it's about.
  const words = s.split(" ");
  for (let j = 0; j < Math.min(6, words.length - 2); j++) {
    const next = bare(words[j + 1]!);
    if (!KIND_WORDS[bare(words[j]!)] || !(DROP.has(next) || KEEP.has(next) || DROP.has(words[j + 1]!))) continue;
    const before = withoutSources(words.slice(0, j).join(" "), platform).split(" ").map(bare).filter(Boolean);
    if (!before.every((w) => KIND_WORDS[w] || MODIFIERS.has(w))) break;
    const head = words.slice(0, j + 1).join(" ");
    const rest = words.slice(j + (KEEP.has(next) ? 1 : 2)).join(" ");
    // "Post on Facebook" is only where it was.
    if (!withoutSources(rest, platform)) break;
    return join(kindOf(head, platform) || fallback, topicOf(rest, platform));
  }

  // Only a kind of thing, like "Chat conversation" or "Social media post on Facebook": nothing to add.
  const plain = withoutSources(s, platform);
  const plainWords = plain.split(" ").map(bare).filter(Boolean);
  if (plainWords.length && plainWords.every((w) => KIND_WORDS[w] || MODIFIERS.has(w)) && plainWords.some((w) => KIND_WORDS[w])) return titleCase(plain);
  if (!plain) return fallback || s;

  // Just what it is about.
  return join("", topicOf(s, platform));
}

/** A review in progress's title until its report names what it's about (on its screen, and in HQ's drawing of it while moving to it). */
export const UNNAMED_TITLE = "Getting the review…";

/**
 * The verdict's headline without its verdict words: "Recycled hoax: doctored shark photo" →
 * "doctored shark photo". A title never starts with how true or trustworthy something is; the
 * verdict has its own place. A kind of thing before the colon ("Facebook post: …") is kept.
 */
export function withoutVerdict(headline: string): string {
  const h = headline.trim().replace(/\s+/g, " ");
  const m = /^([^:]{1,40}):\s+(.+)$/.exec(h);
  if (!m || m[1]!.split(" ").length > 5) return h;
  if (m[1]!.split(/[\s/]+/).some((w) => KIND_WORDS[bare(w)])) return h;
  return m[2]!;
}

/**
 * A review's title line, as on its tree ("Dallas Airport iPad Theft"): from the report's own
 * subject, or, for older reports and servers, its headline without the verdict words.
 */
export function auditTitle(a: { subject?: string | null; headline?: string | null; content_type?: string; platform?: string }): string {
  const rest = withoutVerdict(a.headline ?? "");
  return titleOf(a.subject || rest, { type: a.content_type, platform: a.platform }) || rest || "Review";
}
