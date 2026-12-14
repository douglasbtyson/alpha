import { describe, expect, it } from "vitest";
import { CUBE, ballPose, cubeBalls, drawOrder, swayYaw } from "../src/lib/cube";

describe("the menu button's cube", () => {
  it("is 27 spheres around a middle one that stays put", () => {
    expect(cubeBalls()).toHaveLength(27);
    const middle = ballPose({ x: 0, y: 0, z: 0 }, 1.1, 0.4);
    expect(middle).toMatchObject({ x: 0, y: 0, z: 0, scale: 1 });
  });

  it("faces you squarely with no turn, and draws nearer spheres bigger and brighter", () => {
    expect(ballPose({ x: 1, y: -1, z: 0 }, 0, 0)).toMatchObject({ x: CUBE.gap, y: -CUBE.gap, z: 0 });
    const near = ballPose({ x: 0, y: 0, z: 1 }, 0, 0);
    const far = ballPose({ x: 0, y: 0, z: -1 }, 0, 0);
    expect(near.scale).toBeGreaterThan(far.scale);
    expect(near.alpha).toBeGreaterThan(far.alpha);
  });

  it("fits in its box through the whole sway", () => {
    for (let i = 0; i <= 20; i++) {
      for (const b of cubeBalls()) {
        const p = ballPose(b, swayYaw(i / 20), CUBE.pitch);
        const reach = Math.max(Math.abs(p.x), Math.abs(p.y)) + (CUBE.ball * p.scale) / 2;
        expect(reach).toBeLessThanOrEqual(CUBE.box / 2);
      }
    }
  });

  it("sways around its resting turn and draws the farthest first", () => {
    expect(swayYaw(0)).toBeCloseTo(CUBE.yaw);
    expect(swayYaw(0.25)).toBeCloseTo(CUBE.yaw + CUBE.sway);
    expect(swayYaw(1)).toBeCloseTo(CUBE.yaw);
    const zs = drawOrder().map((b) => ballPose(b, CUBE.yaw, CUBE.pitch).z);
    expect(zs).toEqual([...zs].sort((a, b) => a - b));
  });
});
