import { describe, expect, it } from "vitest";
import { FLOAT, JOSTLE, ORBS, floatPose, floatTrack, jostleDir, orbBox, orbPose, orbTrack } from "../src/lib/orbs";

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

describe("the spheres at rest, with no review in progress", () => {
  it("don't circle: each stays near where the ring stopped, out of step with the others", () => {
    for (let i = 0; i < ORBS.count; i++) {
      const rest = floatPose(i, 0);
      for (let k = 0; k <= 20; k++) {
        const p = floatPose(i, k / 20);
        expect(Math.abs(p.x - rest.x)).toBeLessThanOrEqual(2 * FLOAT.sway + 1e-9);
        expect(Math.abs(p.y - rest.y)).toBeLessThanOrEqual(2 * FLOAT.rise + 1e-9);
        // Its size and brightness stay as they were where it rests.
        expect(p.scale).toBeCloseTo(rest.scale, 9);
        expect(p.opacity).toBeCloseTo(rest.opacity, 9);
      }
    }
    // One in front, in the middle; one behind on each side.
    const [front, left, right] = [0, 1, 2].map((i) => orbPose(i, FLOAT.at));
    expect(front!.depth).toBeCloseTo(1, 6);
    expect(front!.x).toBeCloseTo(0, 6);
    expect(left!.x).toBeCloseTo(-right!.x, 6);
    // Out of step: at any moment each is at a different point of its rise and fall.
    const lift = (i: number, t: number) => floatPose(i, t).y - orbPose(i, FLOAT.at).y;
    expect(lift(0, 0)).not.toBeCloseTo(lift(1, 0), 3);
    expect(lift(1, 0)).not.toBeCloseTo(lift(2, 0), 3);
  });

  it("float centered, come back to where they started, and fit their box", () => {
    const box = orbBox();
    // Where each rests, without its rise and fall: the three of them centered on the box's middle.
    const restY = (i: number) => floatPose(i, 0).y - FLOAT.rise * Math.sin((2 * Math.PI * i) / ORBS.count);
    const radius = (i: number) => (ORBS.size * orbPose(i, FLOAT.at).scale) / 2;
    const top = Math.min(...[0, 1, 2].map((i) => restY(i) - radius(i)));
    const bottom = Math.max(...[0, 1, 2].map((i) => restY(i) + radius(i)));
    expect((top + bottom) / 2).toBeCloseTo(0, 6);
    for (let i = 0; i < ORBS.count; i++) {
      const t = floatTrack(i);
      expect(t.x[0]).toBeCloseTo(t.x[t.x.length - 1]!, 6);
      expect(t.y[0]).toBeCloseTo(t.y[t.y.length - 1]!, 6);
      t.x.forEach((x, k) => expect(Math.abs(x) + (ORBS.size * t.scale[k]!) / 2).toBeLessThanOrEqual(box.width / 2 + 0.01));
      t.y.forEach((y, k) => expect(Math.abs(y) + (ORBS.size * t.scale[k]!) / 2).toBeLessThanOrEqual(box.height / 2 + 0.01));
    }
  });
});

describe("the floating spheres jostled by a tap", () => {
  it("are each knocked away from the others: the one in front up, the two behind out to their sides", () => {
    const [front, left, right] = [0, 1, 2].map(jostleDir);
    for (const d of [front!, left!, right!]) expect(Math.hypot(d.x, d.y)).toBeCloseTo(1, 9);
    expect(front!.x).toBeCloseTo(0, 6);
    expect(front!.y).toBeLessThan(0);
    // Each goes out on its own side of the middle, mirrored.
    expect(Math.sign(left!.x)).toBe(Math.sign(orbPose(1, FLOAT.at).x));
    expect(Math.sign(right!.x)).toBe(Math.sign(orbPose(2, FLOAT.at).x));
    expect(left!.x).toBeCloseTo(-right!.x, 6);
    expect(left!.y).toBeCloseTo(right!.y, 6);
  });

  it("are knocked further than they drift, so the jostle shows", () => {
    expect(JOSTLE.push).toBeGreaterThan(FLOAT.rise);
    expect(JOSTLE.grow).toBeGreaterThan(0);
  });
});
