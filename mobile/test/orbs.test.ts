import { describe, expect, it } from "vitest";
import { ORBS, orbBox, orbPose, orbTrack } from "../src/lib/orbs";

describe("the three loading spheres", () => {
  it("are spread evenly round the ring", () => {
    const angles = [0, 1, 2].map((i) => Math.atan2(orbPose(i, 0).depth, orbPose(i, 0).x / ORBS.radius));
    const gaps = angles.map((a, i) => (((angles[(i + 1) % 3]! - a) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
    for (const g of gaps) expect(g).toBeCloseTo((2 * Math.PI) / 3, 6);
  });

  it("are bigger, brighter and lower in front than behind", () => {
    const front = orbPose(0, 0.25);
    const back = orbPose(0, 0.75);
    expect(front.depth).toBeCloseTo(1, 6);
    expect(back.depth).toBeCloseTo(-1, 6);
    expect(front.scale).toBeGreaterThan(back.scale);
    expect(front.opacity).toBeCloseTo(1, 6);
    expect(back.opacity).toBeCloseTo(ORBS.backOpacity, 6);
    expect(front.y).toBeGreaterThan(back.y);
  });

  it("come back to where they started after one turn, and fit their box", () => {
    const track = orbTrack(1);
    expect(track.at[0]).toBe(0);
    expect(track.at[track.at.length - 1]).toBe(1);
    expect(track.x[0]).toBeCloseTo(track.x[track.x.length - 1]!, 6);
    const box = orbBox();
    for (let i = 0; i < ORBS.count; i++) {
      const t = orbTrack(i);
      t.x.forEach((x, k) => expect(Math.abs(x) + (ORBS.size * t.scale[k]!) / 2).toBeLessThanOrEqual(box.width / 2 + 0.01));
      t.y.forEach((y, k) => expect(Math.abs(y) + (ORBS.size * t.scale[k]!) / 2).toBeLessThanOrEqual(box.height / 2 + 0.01));
    }
  });
});
