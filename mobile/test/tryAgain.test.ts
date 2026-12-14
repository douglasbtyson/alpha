import { describe, expect, it } from "vitest";
import { rerunProblem, tryAgainAction } from "../src/lib/tryAgain";

describe("Try again on a review that didn't finish", () => {
  it("runs the review again when it failed on the server, and looks again when the app lost touch", () => {
    expect(tryAgainAction({ scoopFailed: true })).toBe("rerun");
    expect(tryAgainAction({ scoopFailed: false })).toBe("reload");
    expect(tryAgainAction({})).toBe("reload");
  });

  it("says what to do when the server can't run it again", () => {
    const gone = Object.assign(new Error("This review can no longer be re-run. Submit the content again."), { status: 404 });
    expect(rerunProblem(gone)).toMatch(/Double-tap it again, or share it to troonooz/);
    const busy = Object.assign(new Error("Too many reviews are running (up to 3 at once). Try again in a minute."), { status: 429 });
    expect(rerunProblem(busy)).toBe("Too many reviews are running (up to 3 at once). Try again in a minute.");
    expect(rerunProblem(new Error(""))).toBe("Couldn't start the review again. Try again in a minute.");
    expect(rerunProblem(null)).toBe("Couldn't start the review again. Try again in a minute.");
  });
});
