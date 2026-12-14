import { describe, expect, it } from "vitest";
import { feedAge, feedEmpty, feedNote, feedProblem, keepFeed, keptFeed, storyLine } from "../src/lib/feed";

const now = Date.parse("2026-12-14T12:00:00Z");
const feed = (over = {}) => ({ stories: [], found_at: "2026-12-14T10:00:00Z", finding: false, problem: null, ...over });
const story = { title: "Old storm photos shared as new", source: "AP News", what: "", topic: "Storm Hoaxes", url: "https://apnews.com/x", site: "apnews.com", kind: "news", posted: "2 days ago", image: null };

describe("My HQ's Trending feed", () => {
  it("says how fresh it is", () => {
    expect(feedAge("2026-12-14T11:59:50Z", now)).toBe("just now");
    expect(feedAge("2026-12-14T11:15:00Z", now)).toBe("45 min ago");
    expect(feedAge("2026-12-14T10:00:00Z", now)).toBe("2 hr ago");
    expect(feedAge("2026-12-11T12:00:00Z", now)).toBe("3 days ago");
    expect(feedAge(null, now)).toBe("");
    expect(feedNote(feed(), now)).toBe("Trending for you · updated 2 hr ago");
    expect(feedNote(feed({ finding: true, stories: [story] }), now)).toBe("Trending for you · finding new stories…");
    expect(feedNote(null, now)).toBe("Trending for you");
  });

  it("puts why a story was chosen, who published it and when under its headline", () => {
    expect(storyLine(story)).toBe("Storm Hoaxes · AP News · 2 days ago");
    expect(storyLine({ ...story, topic: "", source: "", posted: null })).toBe("apnews.com");
  });

  it("says what's happening when there are no stories", () => {
    expect(feedEmpty(null, null)).toBe("Finding stories for you…");
    expect(feedEmpty(feed({ finding: true }), null)).toBe("Finding stories for you…");
    expect(feedEmpty(feed(), null)).toMatch(/Pull down/);
    expect(feedEmpty(feed({ problem: "Couldn't find any." }), null)).toBe("Couldn't find any.");
    expect(feedProblem({ message: "Unknown API route", status: 404 })).toMatch(/updates overnight/);
    expect(feedProblem({ message: "Network request failed" })).toBe("Network request failed");
  });

  it("keeps the feed last loaded", () => {
    keepFeed(feed({ stories: [story] }));
    expect(keptFeed()?.stories).toHaveLength(1);
    keepFeed(null);
    expect(keptFeed()).toBeNull();
  });
});
