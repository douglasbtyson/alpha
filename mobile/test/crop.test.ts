import { describe, expect, it } from "vitest";
import { WHOLE, boxRect, cropsToSend, dragBox, fitRect, isWhole, partAt } from "../src/lib/crop";
import { askToCrop, finishCrop, pendingCrop, type CropRequest } from "../src/lib/cropQueue";

const MIN = { w: 0.1, h: 0.1 };
const close = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => {
  for (const k of ["x", "y", "w", "h"] as const) expect(a[k]).toBeCloseTo(b[k], 6);
};

describe("the crop box on screen", () => {
  it("shows the picture as large as it fits, centered", () => {
    // A tall screenshot in a wide area fits its height; a wide photo in a tall area fits its width.
    expect(fitRect(1000, 2000, 400, 600)).toEqual({ left: 50, top: 0, width: 300, height: 600 });
    expect(fitRect(2000, 1000, 400, 600)).toEqual({ left: 0, top: 200, width: 400, height: 200 });
    expect(fitRect(0, 100, 400, 600)).toEqual({ left: 0, top: 0, width: 0, height: 0 });
  });

  it("places the box inside the picture", () => {
    const pic = { left: 50, top: 0, width: 300, height: 600 };
    expect(boxRect(WHOLE, pic)).toEqual(pic);
    expect(boxRect({ x: 0.5, y: 0.25, w: 0.5, h: 0.5 }, pic)).toEqual({ left: 200, top: 150, width: 150, height: 300 });
  });

  it("takes hold of a corner first, then a side, then the inside, and nothing outside", () => {
    const r = { left: 100, top: 100, width: 200, height: 300 };
    expect(partAt(r, 105, 95, 20)).toBe("nw");
    expect(partAt(r, 290, 410, 20)).toBe("se");
    expect(partAt(r, 200, 92, 20)).toBe("n");
    expect(partAt(r, 315, 250, 20)).toBe("e");
    expect(partAt(r, 200, 250, 20)).toBe("move");
    expect(partAt(r, 40, 250, 20)).toBeNull();
    expect(partAt(r, 200, 460, 20)).toBeNull();
    // On a box smaller than two reaches, the nearer side wins.
    const small = { left: 100, top: 100, width: 30, height: 30 };
    expect(partAt(small, 102, 102, 20)).toBe("nw");
    expect(partAt(small, 128, 128, 20)).toBe("se");
  });
});

describe("dragging the crop box", () => {
  const start = { x: 0.2, y: 0.2, w: 0.5, h: 0.5 };

  it("moves the whole box without leaving the picture", () => {
    close(dragBox(start, "move", 0.1, -0.1, MIN), { x: 0.3, y: 0.1, w: 0.5, h: 0.5 });
    close(dragBox(start, "move", 0.9, 0.9, MIN), { x: 0.5, y: 0.5, w: 0.5, h: 0.5 });
    close(dragBox(start, "move", -0.9, -0.9, MIN), { x: 0, y: 0, w: 0.5, h: 0.5 });
  });

  it("moves one side for a side and two for a corner, keeping the opposite ones put", () => {
    close(dragBox(start, "e", 0.1, 0.3, MIN), { x: 0.2, y: 0.2, w: 0.6, h: 0.5 });
    close(dragBox(start, "n", 0.3, -0.1, MIN), { x: 0.2, y: 0.1, w: 0.5, h: 0.6 });
    close(dragBox(start, "nw", 0.1, 0.1, MIN), { x: 0.3, y: 0.3, w: 0.4, h: 0.4 });
    close(dragBox(start, "se", -0.1, 0.2, MIN), { x: 0.2, y: 0.2, w: 0.4, h: 0.7 });
  });

  it("stops at the picture's edges and at the smallest size", () => {
    close(dragBox(start, "se", 1, 1, MIN), { x: 0.2, y: 0.2, w: 0.8, h: 0.8 });
    close(dragBox(start, "nw", -1, -1, MIN), { x: 0, y: 0, w: 0.7, h: 0.7 });
    close(dragBox(start, "w", 0.9, 0, MIN), { x: 0.6, y: 0.2, w: 0.1, h: 0.5 });
    close(dragBox(start, "s", 0, -0.9, MIN), { x: 0.2, y: 0.2, w: 0.5, h: 0.1 });
  });
});

describe("what's sent with the pictures", () => {
  it("sends no crop for whole pictures, and rounds the rest", () => {
    expect(isWhole(WHOLE)).toBe(true);
    expect(isWhole({ x: 0.001, y: 0, w: 0.998, h: 1 })).toBe(true);
    expect(isWhole({ x: 0.1, y: 0, w: 0.9, h: 1 })).toBe(false);
    expect(cropsToSend([WHOLE, WHOLE])).toBeUndefined();
    expect(cropsToSend([])).toBeUndefined();
    expect(cropsToSend([{ x: 0.123456, y: 0.5, w: 0.333333, h: 0.5 }, WHOLE])).toEqual([{ x: 0.1235, y: 0.5, w: 0.3333, h: 0.5 }, null]);
  });
});

describe("handing pictures to the crop screen", () => {
  const request = (log: string[], name: string): CropRequest => ({
    images: [{ uri: `file:///${name}.jpg`, name: `${name}.jpg`, type: "image/jpeg" }],
    mode: "quick",
    source: "app",
    what: "image",
    cleanup: () => log.push(`deleted ${name}`),
  });

  it("keeps the newest pictures waiting, deleting the copies of any they replace", () => {
    const log: string[] = [];
    const a = request(log, "a");
    const b = request(log, "b");
    askToCrop(a);
    expect(pendingCrop()).toBe(a);
    askToCrop(b);
    expect(pendingCrop()).toBe(b);
    expect(b.key).toBeGreaterThan(a.key!);
    expect(log).toEqual(["deleted a"]);
    // Finishing the replaced one changes nothing; finishing the waiting one deletes its copies.
    finishCrop(a);
    expect(pendingCrop()).toBe(b);
    finishCrop(b);
    expect(pendingCrop()).toBeNull();
    expect(log).toEqual(["deleted a", "deleted b"]);
  });

  it("can take the pictures off without deleting them", () => {
    const log: string[] = [];
    const c = request(log, "c");
    askToCrop(c);
    finishCrop(c, true);
    expect(pendingCrop()).toBeNull();
    expect(log).toEqual([]);
  });
});
