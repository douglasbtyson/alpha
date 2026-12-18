import { describe, expect, it } from "vitest";
import { addPictures, changesIn, lookFor, makePictures, notificationPictures, sharePictures, shortcutName, triggerPictures, tryPictures, type Shot } from "../src/lib/setupPictures";

const marks = (s: Shot) => s.rows.filter((r) => r.change).length + (s.backChange ? 1 : 0) + (s.titleChange ? 1 : 0);

describe("the pictures under each setup step", () => {
  const name = shortcutName("opens");
  const sets: Record<string, Shot[]> = {
    add: addPictures(name),
    make: makePictures(),
    share: sharePictures(),
    double: triggerPictures({ id: "double" }, name),
    triple: triggerPictures({ id: "triple" }, name),
    action: triggerPictures({ id: "action" }, name),
    tryOpens: tryPictures("opens"),
    tryStays: tryPictures("stays"),
    ask: notificationPictures("ask"),
    allow: notificationPictures("allow"),
    banners: notificationPictures("banners"),
  };

  it("marks something to tap or change on every screen", () => {
    for (const [id, shots] of Object.entries(sets)) {
      expect(shots.length, id).toBeGreaterThan(0);
      for (const s of shots) expect(marks(s), `${id}: ${s.title}`).toBeGreaterThan(0);
    }
  });

  it("ends each way of starting a review on choosing the shortcut by its name", () => {
    for (const id of ["double", "triple", "action"] as const) {
      const last = triggerPictures({ id }, "check with troonooz App").at(-1);
      expect(last?.rows.find((r) => r.change)).toMatchObject({ text: "check with troonooz App", change: "Choose" });
    }
    expect(sets.triple?.at(-1)?.title).toBe("Triple Tap");
    expect(sets.double?.at(-1)?.title).toBe("Double Tap");
  });

  it("shows the address and the name when the shortcut is made by hand", () => {
    const said = changesIn(makePictures()).join(" | ");
    expect(said).toContain("Review with troonooz");
    expect(makePictures()[0]?.rows.find((r) => r.value)?.value).toBe("troonooz://scan");
  });

  it("draws Settings the way the iPhone's own iOS does", () => {
    expect(lookFor(26)).toBe("glass");
    expect(lookFor(18)).toBe("classic");
    expect(lookFor(null)).toBe("glass");
    expect(triggerPictures({ id: "double" }, name, 17)[0]?.back).toBe("Settings");
    expect(triggerPictures({ id: "double" }, name, 26)[0]?.back).toBe("Apps");
    expect(tryPictures("opens", 17)[1]?.caption).toContain("Settings → troonooz,");
  });

  it("ends the Allow Paste pictures on choosing Allow", () => {
    const shots = tryPictures("opens", 26);
    expect(shots[1]?.rows.find((r) => r.change)).toMatchObject({ text: "Paste from Other Apps", value: "Ask" });
    expect(shots[2]?.rows.map((r) => r.text)).toEqual(["Ask", "Deny", "Allow"]);
    expect(shots[2]?.rows.find((r) => r.change)?.text).toBe("Allow");
  });

  it("asks for Persistent banners only when that's what's left", () => {
    expect(changesIn(sets.banners ?? [])).toEqual(["Notifications, Banner Style: Change to Persistent"]);
    expect(changesIn(sets.allow ?? [])).toEqual(["Notifications, Allow Notifications: Turn on"]);
  });

  it("shows the sheet the Add button opens, with Add Shortcut to tap", () => {
    const sheet = addPictures(name)[0]!;
    expect(sheet.sheet).toBe(true);
    expect(sheet.rows[0]).toMatchObject({ kind: "tile", text: name });
    expect(sheet.rows.at(-1)).toMatchObject({ kind: "primary", text: "Add Shortcut", change: "Tap" });
  });
});
