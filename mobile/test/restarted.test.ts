import { describe, expect, it } from "vitest";
import { RESTART_WINDOW_MS, justRestarted } from "../src/lib/restarted";

describe("a restart for an update", () => {
  it("counts for a minute", () => {
    expect(justRestarted(1000, 1000 + 5000)).toBe(true);
    expect(justRestarted(1000, 1000 + RESTART_WINDOW_MS)).toBe(false);
  });
  it("doesn't count without a note, or with one from the future", () => {
    expect(justRestarted(null, 5000)).toBe(false);
    expect(justRestarted(NaN, 5000)).toBe(false);
    expect(justRestarted(9000, 5000)).toBe(false);
  });
});
