import { describe, expect, it } from "vitest";
import { announce, dismissNotice, newReviews, noticeGroups, noticeSaid, onNotice, withReview } from "../src/lib/newReviews";

describe("the notice for a review that finishes while you read another", () => {
  it("says which kind it is, followed by its title", () => {
    expect(noticeGroups([{ id: "a", kind: "posts", title: "Shark on Flooded I-95" }])).toEqual([{ kind: "posts", heading: "New post review", titles: ["Shark on Flooded I-95"] }]);
    expect(noticeGroups([{ id: "b", kind: "products", title: "90%-Off Designer Handbags" }])).toEqual([{ kind: "products", heading: "New product review", titles: ["90%-Off Designer Handbags"] }]);
    expect(noticeSaid([{ id: "a", kind: "posts", title: "Shark on Flooded I-95" }])).toBe("New post review: Shark on Flooded I-95");
  });
  it("lists several under one heading for each kind, posts first", () => {
    const groups = noticeGroups([
      { id: "c", kind: "products", title: "Winter Jacket" },
      { id: "b", kind: "posts", title: "Storm Photo" },
      { id: "a", kind: "nothing", title: null },
    ]);
    expect(groups).toEqual([
      { kind: "posts", heading: "2 new post reviews", titles: ["Storm Photo"] },
      { kind: "products", heading: "New product review", titles: ["Winter Jacket"] },
    ]);
  });
  it("adds each review once, newest first", () => {
    const one = withReview([], { id: "a", kind: "posts", title: null });
    const two = withReview(one, { id: "b", kind: "products", title: "Jacket" });
    expect(two.map((r) => r.id)).toEqual(["b", "a"]);
    expect(withReview(two, { id: "a", kind: "posts", title: "Shark" })).toEqual([
      { id: "b", kind: "products", title: "Jacket" },
      { id: "a", kind: "posts", title: "Shark" },
    ]);
  });
  it("is shown until it's dismissed", () => {
    let told = 0;
    const stop = onNotice(() => told++);
    announce({ id: "a", kind: "posts", title: "Shark" });
    expect(newReviews()).toHaveLength(1);
    dismissNotice();
    expect(newReviews()).toEqual([]);
    dismissNotice();
    expect(told).toBe(2);
    stop();
  });
});
