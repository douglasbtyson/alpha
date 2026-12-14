import { describe, expect, it } from "vitest";
import { auditTitle, titleCase, titleOf, withoutVerdict } from "../src/lib/title";

describe("an audit's title", () => {
  it("names what it's about like a headline: no kind of thing, not where it was seen", () => {
    const cases: [string, { type?: string; platform?: string }, string][] = [
      ["Facebook post: shark on a flooded I-95", { type: "social_post", platform: "Facebook" }, "Shark on a Flooded I-95"],
      ["Instagram ad for 90%-off designer handbags", { type: "advertisement", platform: "Instagram" }, "90%-Off Designer Handbags"],
      ["Sponsored Instagram post: designer bags at 90% off", {}, "Designer Bags at 90% Off"],
      ["Instagram reel about tariffs", {}, "Tariffs"],
      ["TikTok video claiming the moon landing was faked", {}, "Video Claiming the Moon Landing Was Faked"],
      ["CNN article on storm damage in Florida", { type: "news_article", platform: "CNN" }, "Storm Damage in Florida"],
      ["Amazon listing: wireless earbuds for $9", { type: "marketplace_listing", platform: "Amazon" }, "Wireless Earbuds for $9"],
      ["Facebook Marketplace listing for a used Honda Civic", {}, "Used Honda Civic"],
      ["Online store selling discount sneakers", { type: "online_store" }, "Discount Sneakers"],
      ["Shop page: luxebagsoutlet.shop", {}, "luxebagsoutlet.shop"],
      ["Facebook event: free concert in Central Park", {}, "Free Concert in Central Park"],
      ["Event flyer: city-wide garage sale Saturday", {}, "City-Wide Garage Sale Saturday"],
      ["Text message from “USPS” about a package", { type: "message" }, "Message from “USPS” About a Package"],
      ["Email about a refund from PayPal", {}, "Refund from PayPal"],
      ["X post: celebrity endorsement of a crypto coin", { platform: "X" }, "Celebrity Endorsement of a Crypto Coin"],
      ["nytimes.com article: Fed raises rates", {}, "Fed Raises Rates"],
      ["Post: iPad ringing in backpack at Dallas airport", { type: "social_post" }, "iPad Ringing in Backpack at Dallas Airport"],
      ["Giveaway: free iPhone 17", {}, "Free iPhone 17"],
    ];
    for (const [subject, content, title] of cases) expect(titleOf(subject, content)).toBe(title);
  });

  it("keeps titles already written that way", () => {
    for (const t of ["Dallas Airport iPad Theft", "Shark on Flooded I-95", "90%-Off Designer Handbags", "Soulisfree.com Clothing Store", "AI-Generated Pope Photo", "Moon Landing Hoax Claim"]) {
      expect(titleOf(t, { type: "social_post", platform: "Facebook" })).toBe(t);
    }
  });

  it("writes it in Title Case, keeping capitals, iPad and web addresses as they are", () => {
    expect(titleCase("shark on a flooded I-95")).toBe("Shark on a Flooded I-95");
    expect(titleCase("Dallas Airport iPad theft")).toBe("Dallas Airport iPad Theft");
    expect(titleCase("the DFW iPad Theft On The Plane")).toBe("The DFW iPad Theft on the Plane");
    expect(titleCase("refund from PayPal via nytimes.com")).toBe("Refund from PayPal via nytimes.com");
    expect(titleCase("Musk's $500K match: what we know")).toBe("Musk's $500K Match: What We Know");
  });

  it("names only the kind when that's all there is", () => {
    expect(titleOf("Chat conversation", { type: "message", platform: "Chat app" })).toBe("Chat Conversation");
    expect(titleOf("Social media post on Facebook", {})).toBe("Social Media Post");
    expect(titleOf("TikTok video", {})).toBe("Video");
    expect(titleOf("Instagram post", { platform: "Instagram" })).toBe("Post");
    expect(titleOf("Facebook", { type: "social_post", platform: "Facebook" })).toBe("Post");
    expect(titleOf("", {})).toBe("");
  });

  it("keeps a site or brand that is what it's about", () => {
    expect(titleOf("Article: Amazon layoffs", { type: "news_article", platform: "CNN" })).toBe("Amazon Layoffs");
    expect(titleOf("Facebook ad for iPhone 17 cases", {})).toBe("iPhone 17 Cases");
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
      "Shark on a Flooded I-95",
    );
    expect(auditTitle({ headline: "Mostly accurate: storm closed I-95 on Monday", content_type: "news_article" })).toBe("Storm Closed I-95 on Monday");
    expect(auditTitle({ headline: "" })).toBe("Review");
  });
});
