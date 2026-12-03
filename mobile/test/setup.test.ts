import { describe, expect, it } from "vitest";
import { bannerStyleFrom, shortcutLink } from "../src/lib/setup";

const ID = "0123456789abcdef0123456789abcdef";

describe("one-tap setup", () => {
  it("finds the shortcut's iCloud link in what was copied, and nothing else", () => {
    expect(shortcutLink(`https://www.icloud.com/shortcuts/${ID}`)).toBe(`https://www.icloud.com/shortcuts/${ID}`);
    expect(shortcutLink(`Check with troonooz\nhttps://icloud.com/shortcuts/${ID}/`)).toBe(`https://www.icloud.com/shortcuts/${ID}`);
    expect(shortcutLink("https://example.com/shortcuts/0123456789abcdef")).toBeNull();
    expect(shortcutLink(`http://www.icloud.com/shortcuts/${ID}`)).toBeNull();
    expect(shortcutLink("https://www.icloud.com/shortcuts/short")).toBeNull();
    expect(shortcutLink("")).toBeNull();
    expect(shortcutLink(null)).toBeNull();
  });

  it("reads troonooz's banner style from iOS's alert style", () => {
    expect(bannerStyleFrom(true, 2)).toBe("persistent");
    expect(bannerStyleFrom(true, 1)).toBe("temporary");
    expect(bannerStyleFrom(true, 0)).toBe("off");
    expect(bannerStyleFrom(false, 2)).toBe("off");
    expect(bannerStyleFrom(true, undefined)).toBe("unknown");
  });
});
