import { describe, expect, it } from "vitest";
import { filePart } from "../src/lib/upload";

const shot = { uri: "file:///cache/backtap-1.jpg", name: "iphone-screenshot-2026-12-03T07-34-12.jpg", type: "image/jpeg" };

describe("files in the upload form", () => {
  it("lets Expo's fetch read the file, with the file's name and type", async () => {
    const bytes = new Uint8Array([0xff, 0xd8, 0xff]);
    const part = filePart(shot, async () => bytes) as unknown as { name: string; type: string; bytes(): Promise<Uint8Array> };
    expect(part.name).toBe(shot.name);
    expect(part.type).toBe("image/jpeg");
    expect("bytes" in part).toBe(true);
    await expect(part.bytes()).resolves.toBe(bytes);
  });

  it("stays a plain file reference for React Native's fetch, without copying bytes() into it", () => {
    const part = filePart(shot, async () => new Uint8Array());
    expect({ ...(part as object) }).toEqual(shot);
  });
});
