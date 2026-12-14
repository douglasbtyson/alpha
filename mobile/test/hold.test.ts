import { describe, expect, it } from "vitest";
import { HOLD, heldEnd, holdNote } from "../src/lib/hold";

describe("a held swipe on HQ", () => {
  it("counts past the top or the bottom, far enough", () => {
    expect(heldEnd(0, 2000, 700)).toBeNull();
    expect(heldEnd(-HOLD.pull + 1, 2000, 700)).toBeNull();
    expect(heldEnd(-HOLD.pull, 2000, 700)).toBe("top");
    expect(heldEnd(1300 + HOLD.pull - 1, 2000, 700)).toBeNull();
    expect(heldEnd(1300 + HOLD.pull, 2000, 700)).toBe("bottom");
  });
  it("works for a list shorter than the page", () => {
    expect(heldEnd(HOLD.pull, 300, 700)).toBe("bottom");
    expect(heldEnd(10, 300, 700)).toBeNull();
  });
  it("says what's happening", () => {
    expect(holdNote("holding", true)).toBe("Keep holding to refresh");
    expect(holdNote("refreshing", true)).toBe("Finding new stories…");
    expect(holdNote("refreshing", false)).toBe("Refreshing…");
  });
});
