import { afterEach, describe, expect, it } from "vitest";
import { PANEL, behindOpacity, closeSettings, onSettings, openSettings, pageWith, panelOpacity, settingsOpen, zoomAt } from "../src/lib/settingsPanel";

describe("Settings in the 3D sky", () => {
  afterEach(closeSettings);
  it("opens and closes from anywhere, telling whoever listens once for each change", () => {
    let told = 0;
    const stop = onSettings(() => told++);
    expect(settingsOpen()).toBe(false);
    openSettings();
    openSettings();
    expect(settingsOpen()).toBe(true);
    closeSettings();
    expect(told).toBe(2);
    stop();
    openSettings();
    expect(told).toBe(2);
  });
  it("zooms the page behind it out to half its size, and fades in once the page has begun to pull back", () => {
    expect(zoomAt(0)).toBe(1);
    expect(zoomAt(1)).toBe(PANEL.zoom);
    expect(PANEL.zoom).toBe(0.5);
    expect(zoomAt(0.5)).toBeCloseTo(0.75);
    expect(behindOpacity(0)).toBe(1);
    expect(behindOpacity(1)).toBe(0.5);
    expect(panelOpacity(0)).toBe(0);
    expect(panelOpacity(PANEL.fadeFrom)).toBe(0);
    expect(panelOpacity(1)).toBe(1);
  });
  it("counts as the Settings page while it's open over another page", () => {
    expect(pageWith("/history", true)).toBe("/settings");
    expect(pageWith("/history", false)).toBe("/history");
  });
});
