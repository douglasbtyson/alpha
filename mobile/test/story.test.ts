import { describe, expect, it } from "vitest";
import { STORY, closesStory, growFrom, headlineLine, keepStory, keptStory, openRect, storyProblem } from "../src/lib/story";

describe("an opened story on the Trending feed", () => {
  it("grows out of its row to fill the page", () => {
    const to = openRect(390, 700);
    expect(to).toMatchObject({ x: STORY.inset, w: 390 - 2 * STORY.inset });
    expect(to.y + to.h).toBeLessThan(700);
    const from = { x: 12, y: 300, w: 366, h: 78 };
    const g = growFrom(from, to);
    // Drawn that way, the screen's middle is the row's middle and it's the row's size.
    expect(to.x + to.w / 2 + g.x).toBeCloseTo(from.x + from.w / 2);
    expect(to.y + to.h / 2 + g.y).toBeCloseTo(from.y + from.h / 2);
    expect(to.w * g.scaleX).toBeCloseTo(from.w);
    expect(to.h * g.scaleY).toBeCloseTo(from.h);
  });
  it("keeps stories already opened", () => {
    expect(keptStory("https://a.example/1")).toBeNull();
    keepStory({ url: "https://a.example/1", bullets: ["One"], headlines: [] });
    expect(keptStory("https://a.example/1")?.bullets).toEqual(["One"]);
  });
  it("says why a story can't be opened", () => {
    expect(storyProblem({ message: "Unknown API route", status: 404 })).toMatch(/newest troonooz server/);
    expect(storyProblem({ status: 404, message: "That story isn't on your Trending feed anymore." })).toMatch(/isn't on your Trending feed/);
    expect(storyProblem({})).toMatch(/couldn't read/);
  });
  it("names each headline's source, and closes on a level swipe", () => {
    expect(headlineLine({ source: "", site: "bbc.co.uk", angle: " Leads with the cost " })).toEqual({ source: "bbc.co.uk", angle: "Leads with the cost" });
    expect(closesStory(80, 10)).toBe(true);
    expect(closesStory(-80, 10)).toBe(true);
    expect(closesStory(80, 60)).toBe(false);
    expect(closesStory(20, 0)).toBe(false);
  });
});
