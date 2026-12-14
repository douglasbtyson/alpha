import { describe, expect, it } from "vitest";
import { GLASS, brighten, fanOf, glassLook, mix, panePose, withAlpha } from "../src/lib/glass";
import { rotate } from "../src/lib/tree3d";

const DEG = Math.PI / 180;

describe("glass screens", () => {
  it("leaves a screen as it is when it faces you", () => {
    const p = panePose(0, 0);
    expect(p.skewY).toBeCloseTo(0, 9);
    expect(p.scaleX).toBe(1);
    expect(p.scaleY).toBe(1);
    expect(p.edgeX).toBeCloseTo(0, 9);
    expect(p.edgeY).toBeCloseTo(0, 9);
  });

  it("draws a turned and tipped screen where the 3D turn puts it, with flat transforms only", () => {
    for (const [yaw, pitch] of [[20, -14], [-31, -24], [8, 9], [-5, -20]] as const) {
      const pose = panePose(yaw, pitch);
      for (const [x, y] of [[60, 26], [-60, 26], [60, -26], [-60, -26]] as const) {
        // The corner turned in 3D, seen straight on...
        const turned = rotate({ x, y, z: 0 }, yaw * DEG, pitch * DEG, 0);
        // ...is where the scales and then the shear move it.
        const sx = x * pose.scaleX;
        const sy = y * pose.scaleY + sx * Math.tan(pose.skewY * DEG);
        expect(sx).toBeCloseTo(turned.x, 6);
        expect(sy).toBeCloseTo(turned.y, 6);
      }
      // The back of the screen is where its 3D back is.
      const back = rotate({ x: 0, y: 0, z: -GLASS.depth }, yaw * DEG, pitch * DEG, 0);
      expect(pose.edgeX).toBeCloseTo(back.x, 6);
      expect(pose.edgeY).toBeCloseTo(back.y, 6);
    }
  });

  it("shows the bottom edge of a screen leaning back, and the left edge of one turned to the right", () => {
    expect(panePose(0, -GLASS.leanBack).edgeY).toBeGreaterThan(0);
    expect(panePose(20, -GLASS.leanBack).edgeX).toBeLessThan(0);
    expect(panePose(-20, -GLASS.leanBack).edgeX).toBeGreaterThan(0);
  });

  it("turns screens at the sides of the ring a little outward, and the front one not at all", () => {
    expect(fanOf(0)).toBe(0);
    expect(fanOf(-Math.PI / 2)).toBeCloseTo(-GLASS.fan, 9);
    expect(Math.abs(fanOf(2))).toBeLessThanOrEqual(GLASS.fan);
  });

  it("mixes colors and makes them see-through", () => {
    expect(withAlpha("#0f766e", 0.5)).toBe("rgba(15, 118, 110, 0.5)");
    expect(withAlpha("#fff", 2)).toBe("rgba(255, 255, 255, 1)");
    expect(withAlpha("red", 0.5)).toBe("red");
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mix("#0f766e", "#0f766e", 0.3)).toBe("#0f766e");
    expect(mix("red", "#ffffff", 0.5)).toBe("red");
  });

  it("makes glass that's see-through, lit, and clearer when it's open", () => {
    const theme = { isDark: true, tint: "#121a25", fill: 0.38, sheen: "linear-gradient(170deg, white 0px, transparent 60px)", rim: "rgba(255, 255, 255, 0.25)", shadow: "rgba(0, 0, 0, 0.45)" };
    const alpha = (c: string) => Number(/, ([\d.]+)\)$/.exec(c)![1]);
    const normal = glassLook("#f87171", theme);
    const strong = glassLook("#f87171", theme, "strong");
    expect(alpha(normal.fill)).toBeLessThan(0.5);
    expect(alpha(strong.fill)).toBeGreaterThan(alpha(normal.fill));
    // A colored glow, a shadow underneath, and a highlight along the top.
    expect(normal.shadow.split(/,(?![^()]*\))/).length).toBe(3);
    expect(normal.shadow).toContain("inset");
    expect(normal.sheen).toBe(theme.sheen);
  });
});

describe("a new review's row, 50% brighter", () => {
  it("scales each of red, green and blue by half again, kept within range", () => {
    expect(brighten("#291943", 1.5)).toBe("#3e2665");
    expect(brighten("#e9e1ff", 1.5)).toBe("#ffffff");
    expect(brighten("#000", 1.5)).toBe("#000000");
    // Other kinds of color come back as they are.
    expect(brighten("rgba(1, 2, 3, 0.5)", 1.5)).toBe("rgba(1, 2, 3, 0.5)");
  });
});
