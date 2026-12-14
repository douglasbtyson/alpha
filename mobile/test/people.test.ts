import { describe, expect, it } from "vitest";
import { personDetail, personTitle, usageText } from "../src/lib/people";
import type { SharedPerson } from "../src/lib/types";

const NOW = Date.parse("2026-12-08T12:00:00Z");
const sam: SharedPerson = {
  id: "p0123456789a",
  name: "Sam",
  login: "sam@example.com",
  first_seen: "2026-12-01T10:00:00Z",
  last_seen: "2026-12-06T12:00:00Z",
  blocked: false,
  scoops: 7,
  last_30_days: { quick: 3, thorough: 1 },
};

describe("the People card", () => {
  it("says how much someone has used troonooz", () => {
    expect(usageText(sam)).toBe("Last 30 days: 3 quick reviews, 1 thorough review");
    expect(usageText({ scoops: 1, last_30_days: { quick: 1, thorough: 0 } })).toBe("Last 30 days: 1 quick review");
    expect(usageText({ scoops: 4, last_30_days: { quick: 0, thorough: 2 } })).toBe("Last 30 days: 2 thorough reviews");
    expect(usageText({ scoops: 9, last_30_days: { quick: 0, thorough: 0 } })).toBe("No reviews in the last 30 days");
  });

  it("names them, with their account and when they last used it", () => {
    expect(personTitle(sam)).toBe("Sam");
    expect(personDetail(sam, NOW)).toBe("sam@example.com · last used 2 days ago");
    const noName = { ...sam, name: " " };
    expect(personTitle(noName)).toBe("sam@example.com");
    expect(personDetail(noName, NOW)).toBe("last used 2 days ago");
  });
});
