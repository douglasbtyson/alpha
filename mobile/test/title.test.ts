import { describe, expect, it } from "vitest";
import { auditTitle, titleOf, withoutVerdict } from "../src/lib/title";

describe("an audit's title", () => {
  it("names the kind of thing and what it's about, not where it was seen", () => {
    const cases: [string, { type?: string; platform?: string }, string][] = [
      ["Facebook post: shark on a flooded I-95", { type: "social_post", platform: "Facebook" }, "Post: shark on a flooded I-95"],
      ["Instagram ad for 90%-off designer handbags", { type: "advertisement", platform: "Instagram" }, "Ad: 90%-off designer handbags"],
      ["Sponsored Instagram post: designer bags at 90% off", {}, "Ad: designer bags at 90% off"],
      ["Instagram reel about tariffs", {}, "Video: tariffs"],
      ["TikTok video claiming the moon landing was faked", {}, "Video: claiming the moon landing was faked"],
      ["CNN article on storm damage in Florida", { type: "news_article", platform: "CNN" }, "Article: storm damage in Florida"],
      ["News article about a storm", {}, "Article: storm"],
      ["Amazon listing: wireless earbuds for $9", { type: "marketplace_listing", platform: "Amazon" }, "Product: wireless earbuds for $9"],
      ["Facebook Marketplace listing for a used Honda Civic", {}, "Product: used Honda Civic"],
      ["Online store selling discount sneakers", { type: "online_store" }, "Vendor: discount sneakers"],
      ["Shop page: luxebagsoutlet.shop", {}, "Vendor: luxebagsoutlet.shop"],
      ["Facebook event: free concert in Central Park", {}, "Event: free concert in Central Park"],
      ["Event flyer: city-wide garage sale Saturday", {}, "Event: city-wide garage sale Saturday"],
      ["Text message from “USPS” about a package", { type: "message" }, "Message: from “USPS” about a package"],
      ["Email about a refund from PayPal", {}, "Email: refund from PayPal"],
      ["X post: celebrity endorsement of a crypto coin", { platform: "X" }, "Post: celebrity endorsement of a crypto coin"],
      ["nytimes.com article: Fed raises rates", {}, "Article: Fed raises rates"],
      ["Product review video: robot vacuum", {}, "Video: robot vacuum"],
      ["Blog post about a miracle diet", {}, "Article: miracle diet"],
    ];
    for (const [subject, content, title] of cases) expect(titleOf(subject, content)).toBe(title);
  });

  it("keeps titles already written that way", () => {
    for (const t of ["Ad: 90%-off designer handbags", "Article: storm floods I-95", "Event: free concert Saturday", "Vendor: luxebagsoutlet.shop", "Product: AirPods Pro 3 for $29", "Claim: drinking bleach cures colds"]) {
      expect(titleOf(t, { type: "social_post", platform: "Facebook" })).toBe(t);
    }
    // A kind it doesn't know is kept, without the site.
    expect(titleOf("Giveaway: free iPhone 17", {})).toBe("Giveaway: free iPhone 17");
    expect(titleOf("Facebook giveaway: free iPhone 17", {})).toBe("Giveaway: free iPhone 17");
  });

  it("adds the kind from the report when the title only says what it's about", () => {
    expect(titleOf("Shark on a flooded I-95", { type: "social_post" })).toBe("Post: Shark on a flooded I-95");
    expect(titleOf("Shark photo on I-95", { type: "image" })).toBe("Image: Shark photo on I-95");
    expect(titleOf("Storm floods I-95 on Facebook", { type: "social_post", platform: "Facebook" })).toBe("Post: Storm floods I-95");
    // Without a kind, just what it's about.
    expect(titleOf("Shark on a flooded I-95", { type: "other" })).toBe("Shark on a flooded I-95");
  });

  it("names only the kind when that's all there is", () => {
    expect(titleOf("Chat conversation", { type: "message", platform: "Chat app" })).toBe("Chat conversation");
    expect(titleOf("Social media post on Facebook", {})).toBe("Social media post");
    expect(titleOf("TikTok video", {})).toBe("Video");
    expect(titleOf("Instagram post", { platform: "Instagram" })).toBe("Post");
    expect(titleOf("Facebook", { type: "social_post", platform: "Facebook" })).toBe("Post");
    expect(titleOf("", {})).toBe("");
  });

  it("keeps a site or brand that is what it's about", () => {
    expect(titleOf("Article: Amazon layoffs", { type: "news_article", platform: "CNN" })).toBe("Article: Amazon layoffs");
    expect(titleOf("Facebook ad for iPhone 17 cases", {})).toBe("Ad: iPhone 17 cases");
  });
});

describe("an audit's title line", () => {
  it("never starts with the verdict", () => {
    expect(withoutVerdict("Recycled hoax: doctored shark photo from 2011")).toBe("doctored shark photo from 2011");
    expect(withoutVerdict("Mostly accurate: storm closed I-95 on Monday")).toBe("storm closed I-95 on Monday");
    expect(withoutVerdict("Facebook post: shark on a flooded I-95")).toBe("Facebook post: shark on a flooded I-95");
    expect(withoutVerdict("An ordinary chat with nothing to fact-check")).toBe("An ordinary chat with nothing to fact-check");
  });

  it("uses the audit's own title, or else its headline without the verdict", () => {
    expect(auditTitle({ subject: "Facebook post: shark on a flooded I-95", headline: "Recycled hoax: doctored shark photo", content_type: "social_post", platform: "Facebook" })).toBe(
      "Post: shark on a flooded I-95",
    );
    expect(auditTitle({ headline: "Mostly accurate: storm closed I-95 on Monday", content_type: "news_article" })).toBe("Article: storm closed I-95 on Monday");
    expect(auditTitle({ headline: "" })).toBe("Audit");
  });
});
