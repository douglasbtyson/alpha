import { describe, expect, it } from "vitest";
import { SCAN_URL, checkInputFromShare, modeParam, systemPathFor } from "../src/lib/incoming";
import { redirectSystemPath } from "../src/app/+native-intent";

describe("links the system opens", () => {
  it("sends Share-sheet links to the share screen and leaves other links alone", () => {
    expect(systemPathFor("troonooz://dataUrl=troonoozShareKey?nonce=123#media")).toBe("/share");
    expect(systemPathFor("/dataUrl=troonoozShareKey#weburl")).toBe("/share");
    expect(systemPathFor("troonooz://report/abc?server=https%3A%2F%2Fpc.ts.net")).toBe("troonooz://report/abc?server=https%3A%2F%2Fpc.ts.net");
    expect(systemPathFor(SCAN_URL)).toBe(SCAN_URL);
    expect(redirectSystemPath({ path: "troonooz://dataUrl=k#text", initial: true })).toBe("/share");
  });

  it("reads the check mode from the Back Tap link, falling back to the app's setting", () => {
    expect(modeParam("thorough", "quick")).toBe("thorough");
    expect(modeParam(["quick"], "thorough")).toBe("quick");
    expect(modeParam(undefined, "quick")).toBe("quick");
    expect(modeParam("everything", "thorough")).toBe("thorough");
  });
});

describe("what was shared", () => {
  it("sends shared screenshots and photos as images", () => {
    const input = checkInputFromShare({
      files: [
        { path: "file:///tmp/a.png", mimeType: "image/png", fileName: "IMG_1.PNG" },
        { path: "file:///tmp/b.jpeg", mimeType: "image/jpeg", fileName: null },
        { path: "file:///tmp/c.mov", mimeType: "video/quicktime", fileName: "clip.mov" },
      ],
    });
    expect(input).toEqual({
      images: [
        { uri: "file:///tmp/a.png", name: "IMG_1.PNG", type: "image/png" },
        { uri: "file:///tmp/b.jpeg", name: "shared-2.jpg", type: "image/jpeg" },
      ],
      urls: [],
      text: "",
    });
  });

  it("sends a shared link once, with the page title as context", () => {
    expect(checkInputFromShare({ text: "https://news.example/story", webUrl: "https://news.example/story" })).toEqual({
      images: [],
      urls: ["https://news.example/story"],
      text: "",
    });
    expect(checkInputFromShare({ text: "Look at this https://shop.example/deal", webUrl: "https://shop.example/deal", meta: { title: "80% off" } })).toEqual({
      images: [],
      urls: ["https://shop.example/deal"],
      text: "Look at this https://shop.example/deal\n\nPage title: 80% off",
    });
  });

  it("sends shared text on its own", () => {
    expect(checkInputFromShare({ text: "  Forwarded: the bank needs your PIN today  " })).toEqual({ images: [], urls: [], text: "Forwarded: the bank needs your PIN today" });
  });

  it("caps the number of images and ignores non-web links", () => {
    const files = Array.from({ length: 7 }, (_, i) => ({ path: `file:///tmp/${i}.jpg`, mimeType: "image/jpeg" }));
    const input = checkInputFromShare({ files, webUrl: "javascript:alert(1)" })!;
    expect(input.images).toHaveLength(4);
    expect(input.urls).toEqual([]);
  });

  it("returns nothing when there's nothing troonooz can check", () => {
    expect(checkInputFromShare(null)).toBeNull();
    expect(checkInputFromShare({ text: "   ", files: [{ path: "file:///tmp/c.mov", mimeType: "video/mp4" }] })).toBeNull();
  });
});
