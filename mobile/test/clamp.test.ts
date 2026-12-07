import { describe, expect, it } from "vitest";
import { clampAt } from "../src/lib/clamp";

describe("cutting a part of the briefing before a light-blue …", () => {
  const text = "Registered March 2024 via Alibaba Cloud, owner hidden, and copies a real store's photos";
  const lines = ["Registered March 2024 via Alibaba ", "Cloud, owner hidden, and copies a ", "real store's photos"];

  it("keeps everything when it fits", () => {
    expect(clampAt(text, lines, 3)).toBeNull();
    expect(clampAt(text, lines.slice(0, 2), 2)).toBeNull();
  });

  it("cuts between words, with room for the …, and drops a dangling comma", () => {
    const cut = clampAt(text, lines, 2)!;
    expect(text.slice(0, cut)).toBe("Registered March 2024 via Alibaba Cloud, owner hidden, and copies");
    const one = clampAt(text, lines, 1)!;
    expect(text.slice(0, one)).toBe("Registered March 2024 via");
    const comma = "Alpha beta, gamma delta epsilon";
    expect(comma.slice(0, clampAt(comma, ["Alpha beta, gam", "ma delta epsilon"], 1)!)).toBe("Alpha beta");
  });

  it("cuts a very long word where it is", () => {
    const long = "Seehttps://example.com/a/very/long/path/that/goes/on/and/on more";
    const cut = clampAt(long, ["Seehttps://example.com/a/very/long/path/", "that/goes/on/and/on more"], 1)!;
    expect(cut).toBe(38);
  });
});
