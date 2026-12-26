import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Fence } from "../src/components/troolies/Fence";
import { closeTroolies, openTroolies, trooliesOpen } from "../src/lib/troolies/panel";
import { fell, guard, lastSnag, nowAt, onSnag } from "../src/lib/troolies/snag";

// The game had never been on a real iPhone when this was written: whatever goes wrong there, the app has to go on.
describe("Troolies, when something in it fails", () => {
  afterEach(() => {
    nowAt("");
    openTroolies();
    closeTroolies();
  });

  it("closes the game, and keeps what went wrong and where until it's opened again", () => {
    const told = vi.fn();
    const stop = onSnag(told);
    openTroolies();
    nowAt("warp first-omg-year");
    fell(new TypeError("undefined is not\n a function"));
    expect(trooliesOpen()).toBe(false);
    expect(lastSnag()).toBe("warp first-omg-year, TypeError: undefined is not a function");
    // One thing going wrong can set off others on the way out: the first is the one to tell.
    fell(new Error("and another"));
    expect(lastSnag()).toContain("undefined is not a function");
    expect(told).toHaveBeenCalledTimes(1);
    openTroolies();
    expect(lastSnag()).toBeNull();
    expect(told).toHaveBeenCalledTimes(2);
    stop();
  });

  it("tells it in a line that fits under the card, whatever was thrown", () => {
    openTroolies();
    fell("x".repeat(900));
    expect(lastSnag()!.length).toBeLessThanOrEqual(160);
    openTroolies();
    nowAt("");
    fell(undefined);
    expect(lastSnag()).toBe("undefined");
  });

  it("never tells the last visit's place for this one", () => {
    openTroolies();
    nowAt("claim louvre-password");
    closeTroolies();
    openTroolies();
    fell(new Error("before anything was drawn"));
    expect(lastSnag()).toBe("opening, Error: before anything was drawn");
  });

  it("takes the errors nobody caught while the game is on screen, which would close the app, and gives them back", () => {
    const usual = vi.fn();
    let handler: (error: unknown, isFatal?: boolean) => void = usual;
    const utils = { getGlobalHandler: () => handler, setGlobalHandler: (h: typeof handler) => void (handler = h) };
    openTroolies();
    const giveBack = guard(utils);
    // One that closes nothing is nobody's business here.
    handler(new Error("only a warning"), false);
    expect(usual).toHaveBeenCalledTimes(1);
    expect(trooliesOpen()).toBe(true);
    handler(new Error("a tap went wrong"), true);
    expect(usual).toHaveBeenCalledTimes(1);
    expect(trooliesOpen()).toBe(false);
    expect(lastSnag()).toBe("opening, Error: a tap went wrong");
    giveBack();
    expect(handler).toBe(usual);
  });

  it("leaves out what failed while the game closes, and tries it again when it's opened again", () => {
    const next = (was: { fallen: boolean; open: boolean }, open: boolean) => ({ ...was, ...Fence.getDerivedStateFromProps({ open }, was) });
    const failed = { open: true, ...Fence.getDerivedStateFromError() } as { fallen: boolean; open: boolean };
    expect(next(failed, true).fallen).toBe(true);
    const closed = next(failed, false);
    expect(closed.fallen).toBe(true);
    // (Tapped again on its way out, before it was gone.)
    expect(next(closed, true).fallen).toBe(false);
  });

  it("does nothing where there's no such place for errors", () => {
    expect(() => guard(undefined)()).not.toThrow();
  });
});

describe("Troolies's files", () => {
  it("never load each other around in a circle, which on an iPhone can leave one of them half made", () => {
    const folder = fileURLToPath(new URL("../src/lib/troolies/", import.meta.url));
    const files = readdirSync(folder).filter((f) => f.endsWith(".ts"));
    const loads = new Map(files.map((f) => [f, [...readFileSync(folder + f, "utf8").matchAll(/^import (?!type )[^;]* from "\.\/([\w]+)";/gm)].map((m) => `${m[1]}.ts`)]));
    expect(loads.get("deck.ts")).toContain("fishy.ts");
    const around = (file: string, way: string[]): string[] | null => {
      if (way.includes(file)) return [...way.slice(way.indexOf(file)), file];
      for (const next of loads.get(file) ?? []) {
        const found = around(next, [...way, file]);
        if (found) return found;
      }
      return null;
    };
    for (const file of files) expect(around(file, [])).toBeNull();
  });
});
