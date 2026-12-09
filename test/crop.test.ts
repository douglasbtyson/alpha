import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { applyCrops, cropImage, isWhole, parseCrops } from "../src/server/crop.js";
import { solidJpeg, solidPng } from "./helpers.js";

describe("cropping before a scoop", () => {
  it("reads the app's boxes, one per picture, and ignores anything unreadable", () => {
    expect(parseCrops(JSON.stringify([{ x: 0.1, y: 0.2, w: 0.5, h: 0.4 }, null]))).toEqual([{ x: 0.1, y: 0.2, w: 0.5, h: 0.4 }, null]);
    expect(parseCrops("not json")).toEqual([]);
    expect(parseCrops(undefined)).toEqual([]);
    expect(parseCrops([{ x: "a" }])).toEqual([null]);
    // A box that keeps everything, or almost nothing, is no crop; one past the edge is kept inside.
    expect(parseCrops([{ x: 0, y: 0, w: 1, h: 1 }, { x: 0.5, y: 0.5, w: 0.001, h: 0.5 }])).toEqual([null, null]);
    expect(parseCrops([{ x: 0.5, y: -0.2, w: 0.9, h: 0.5 }])).toEqual([{ x: 0.5, y: 0, w: 0.5, h: 0.5 }]);
    expect(isWhole({ x: 0.001, y: 0, w: 0.999, h: 1 })).toBe(true);
  });

  it("cuts the box out, keeping PNG as PNG and making other pictures JPEG", async () => {
    const png = await cropImage(await solidPng(390, 844), { x: 0, y: 0.25, w: 0.5, h: 0.5 });
    expect(png!.mimeType).toBe("image/png");
    const m = await sharp(png!.buffer).metadata();
    expect([m.width, m.height]).toEqual([195, 422]);
    const jpg = await cropImage(await solidJpeg(1000, 500), { x: 0.5, y: 0, w: 0.5, h: 1 });
    expect(jpg!.mimeType).toBe("image/jpeg");
    expect((await sharp(jpg!.buffer).metadata()).width).toBe(500);
    expect(await cropImage(Buffer.from("not a picture"), { x: 0, y: 0, w: 0.5, h: 0.5 })).toBeNull();
  });

  it("crops a turned photo as the phone showed it, upright", async () => {
    // 600 wide, 400 tall as stored, marked to be shown turned a quarter (orientation 6): upright it's 400 by 600.
    const turned = await sharp({ create: { width: 600, height: 400, channels: 3, background: "#888" } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const cut = await cropImage(turned, { x: 0, y: 0, w: 1, h: 0.5 });
    const m = await sharp(cut!.buffer).metadata();
    expect([m.width, m.height]).toEqual([400, 300]);
  });

  it("crops only the pictures with a box, and counts them", async () => {
    const files = [
      { name: "a.png", mimeType: "image/png", buffer: await solidPng(100, 100) },
      { name: "b.heic", mimeType: "image/jpeg", buffer: await solidJpeg(100, 100) },
      { name: "c.txt", mimeType: "text/plain", buffer: Buffer.from("hi") },
    ];
    const out = await applyCrops(files, [null, { x: 0, y: 0, w: 0.5, h: 0.5 }, { x: 0, y: 0, w: 0.5, h: 0.5 }]);
    expect(out.cropped).toBe(1);
    expect(out.files[0]).toBe(files[0]);
    expect(out.files[1]!.name).toBe("b.jpg");
    expect(out.files[2]).toBe(files[2]);
  });
});
