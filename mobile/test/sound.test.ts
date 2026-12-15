import { describe, expect, it } from "vitest";
import { SOUND, WHOOSH_COVERS_MS, fadeSteps, finishedSince, loopsFor, warpsOnArrival } from "../src/lib/soundPlan";

describe("troonooz's sounds", () => {
  it("hums while troonooz is on screen, and pulses as well while a review is in progress", () => {
    expect(loopsFor({ on: true, active: true, running: false })).toEqual({ hum: true, pulse: false });
    expect(loopsFor({ on: true, active: true, running: true })).toEqual({ hum: true, pulse: true });
  });

  it("is silent with Sounds turned off, or with troonooz in the background", () => {
    expect(loopsFor({ on: false, active: true, running: true })).toEqual({ hum: false, pulse: false });
    expect(loopsFor({ on: true, active: false, running: true })).toEqual({ hum: false, pulse: false });
  });

  it("boops when a review in progress finishes with a result", () => {
    const running = [{ id: "a", status: "running" as const }];
    expect(finishedSince(running, [{ id: "a", status: "done" }])).toBe(true);
    expect(finishedSince(running, [{ id: "a", status: "matched" }])).toBe(true);
    // Still going, failed, or cancelled: no boop.
    expect(finishedSince(running, running)).toBe(false);
    expect(finishedSince(running, [{ id: "a", status: "error" }])).toBe(false);
    // Finished before the list first arrived: nothing was heard starting, so nothing is heard ending.
    expect(finishedSince([], [{ id: "a", status: "done" }])).toBe(false);
    expect(finishedSince([{ id: "b", status: "done" }], [{ id: "b", status: "done" }])).toBe(false);
  });

  it("keeps everything low, and fades the hum in and out in small steps", () => {
    expect(SOUND.hum).toBeLessThanOrEqual(0.3);
    expect(SOUND.zap).toBeLessThanOrEqual(0.3);
    const up = fadeSteps(0, 1, SOUND.humFadeMs);
    expect(up).toHaveLength(SOUND.humFadeMs / SOUND.stepMs);
    expect(up[up.length - 1]).toBe(1);
    expect(up.every((v, i) => i === 0 || v > up[i - 1]!)).toBe(true);
    // From partway, it takes only the time that's left, and always ends on the level asked for.
    const down = fadeSteps(0.5, 0, SOUND.humFadeMs);
    expect(down).toHaveLength(Math.round(up.length / 2));
    expect(down[down.length - 1]).toBe(0);
    expect(fadeSteps(1, 1, 500)).toEqual([1]);
  });

  it("plays the warp on a new screen, unless a whoosh has just led there", () => {
    expect(warpsOnArrival(0, 10_000)).toBe(true);
    // A review popping out of its row whooshes, and its page opens half a second later: no warp on top.
    expect(warpsOnArrival(10_000, 10_500)).toBe(false);
    expect(warpsOnArrival(10_000, 10_000 + WHOOSH_COVERS_MS + 1)).toBe(true);
    expect(SOUND.warp).toBeLessThanOrEqual(0.5);
    expect(SOUND.whoosh).toBeLessThanOrEqual(0.5);
  });
});
