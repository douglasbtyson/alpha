import { afterEach, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

const SPEED_VARS = ["TROONOOZ_QUICK_EFFORT", "TROONOOZ_QUICK_SEARCHES", "TROONOOZ_TRIAGE_MODEL", "TROONOOZ_FAST_MODE"];

describe("speed defaults", () => {
  const saved = Object.fromEntries(SPEED_VARS.map((k) => [k, process.env[k]]));
  afterEach(() => {
    for (const k of SPEED_VARS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  it("keeps quick audits light, checks stories with Haiku, and runs Opus in fast mode", () => {
    for (const k of SPEED_VARS) delete process.env[k];
    const c = loadConfig();
    expect(c.quickEffort).toBe("low");
    expect(c.quickSearches).toBe(2);
    expect(c.triageModel).toBe("claude-haiku-5-5");
    expect(c.fastMode).toBe(true);
  });

  it("lets each one be changed in .env", () => {
    process.env.TROONOOZ_QUICK_EFFORT = "medium";
    process.env.TROONOOZ_QUICK_SEARCHES = "3";
    process.env.TROONOOZ_TRIAGE_MODEL = "claude-opus-5-5";
    process.env.TROONOOZ_FAST_MODE = "off";
    const c = loadConfig();
    expect([c.quickEffort, c.quickSearches, c.triageModel, c.fastMode]).toEqual(["medium", 3, "claude-opus-5-5", false]);
  });
});
