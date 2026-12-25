import { describe, expect, it } from "vitest";
import { announce, dismissNotice, holdNotice, newReviews, noticeGroups, noticeSaid, noticeSeen, onNotice, plainNote, say, withReview } from "../src/lib/newReviews";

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

  it("waits while a screen keeps it back, and then says all that finished meanwhile", () => {
    announce({ id: "a", kind: "posts", title: "Shark" });
    const letGo = holdNotice();
    const letGoToo = holdNotice();
    expect(newReviews()).toEqual([]);
    // (The same list each time it's asked for: a screen that watches it isn't drawn again for nothing.)
    expect(newReviews()).toBe(newReviews());
    announce({ id: "b", kind: "products", title: "Handbags" });
    say("Review irrelevant");
    expect(plainNote()).toBeNull();
    letGo();
    letGo();
    expect(newReviews()).toEqual([]);
    letGoToo();
    expect(newReviews().map((r) => r.id)).toEqual(["b", "a"]);
    expect(plainNote()).toBe("Review irrelevant");
    dismissNotice();
    expect(newReviews()).toEqual([]);
  });

  it("leaves out a review that has been opened meanwhile", () => {
    const letGo = holdNotice();
    announce({ id: "a", kind: "posts", title: "Shark" });
    announce({ id: "b", kind: "products", title: "Handbags" });
    noticeSeen("a");
    letGo();
    expect(newReviews().map((r) => r.id)).toEqual(["b"]);
    noticeSeen("b");
    expect(newReviews()).toEqual([]);
  });
});

import { irrelevantSince } from "../src/lib/newReviews";

describe("a review stopped as irrelevant", () => {
  const at = Date.parse("2026-12-18T14:00:10Z");
  const ended = { id: "a", status: "error", error_code: "irrelevant", finished_at: "2026-12-18T14:00:05Z" };
  it("is noticed when it was in progress, or started and ended between two looks", () => {
    expect(irrelevantSince([{ id: "a", status: "running" }], [ended], at)).toBe(true);
    expect(irrelevantSince([], [ended], at)).toBe(true);
  });
  it("is noticed once, and not for a failure, a cancel or an old one", () => {
    expect(irrelevantSince([ended], [ended], at)).toBe(false);
    expect(irrelevantSince([{ id: "a", status: "running" }], [{ ...ended, error_code: "cancelled" }], at)).toBe(false);
    expect(irrelevantSince([], [{ ...ended, finished_at: "2026-12-18T13:58:00Z" }], at)).toBe(false);
  });
});
