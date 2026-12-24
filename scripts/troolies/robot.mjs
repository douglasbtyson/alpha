/**
 * Plays whole flights of Troolies in a browser, as a check after a change (docs/troolies.md): it
 * flies in from Settings, answers every stop (some with a tap, some with a flick of the bubble), and
 * takes a picture of each kind of screen on the way.
 *
 *   node scripts/troolies/preview.mjs <folder> --debug
 *   node scripts/troolies/robot.mjs <folder> [--size=393x852] [--right=0.7] [--flights=1] [--day=2027-01-04] [--still]
 *
 * `--right` is the share of stops it gets right. `--day` plays as if it were that day, by someone who
 * has flown before, so the day's planet has its own rule and route and Oo whispers its tips (without
 * it, it's someone's very first flight). `--still` turns Reduce Motion on, and the pictures go in
 * <folder>/shots. It needs Playwright and its browser (Claude Code's cloud sessions have both;
 * elsewhere: npm install --no-save playwright, then npx playwright install chromium). It ends with
 * an error if a stop can't be played, or if the page reports a problem.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const folder = resolve(process.argv[2] ?? ".");
const option = (name, normal) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? normal;
const [width, height] = option("size", "393x852").split("x").map(Number);
const share = Number(option("right", "0.7"));
const day = option("day", null);
const deck = JSON.parse(readFileSync(fileURLToPath(new URL("../../mobile/src/lib/troolies/deck.json", import.meta.url)), "utf8"));
const shots = join(folder, "shots", [day ?? "first", option("size", "")].filter(Boolean).join("-"));
mkdirSync(shots, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, reducedMotion: process.argv.includes("--still") ? "reduce" : "no-preference" });
if (day)
  await context.addInitScript((today) => {
    const Real = Date;
    const ahead = Real.parse(`${today}T12:00:00`) - Real.now();
    globalThis.Date = class extends Real {
      constructor(...at) {
        super(...(at.length ? at : [Real.now() + ahead]));
      }
      static now() {
        return Real.now() + ahead;
      }
    };
    const before = new Real(Real.parse(`${today}T12:00:00Z`) - 864e5).toISOString().slice(0, 10);
    localStorage.setItem("troonooz.troolies", JSON.stringify({ v: 1, days: { [before]: { score: 2100, lit: 2, grid: "🟢⚫" } }, streak: { n: 1, last: before, best: 1 }, points: 2100, best: { flight: 2100, rush: 0, rushRight: 0 }, flights: 1, looks: ["cap"], seen: 1, hints: { claim: true, trio: true, warp: true, boss: true } }));
  }, day);
const page = await context.newPage();
const fingers = await context.newCDPSession(page);
let problems = 0;
const problem = (...words) => {
  problems++;
  console.log("PROBLEM:", ...words);
};
page.on("console", (m) => {
  // (Browsers have no native driver: React Native says so once.)
  if (/error|warning/.test(m.type()) && !m.text().includes("useNativeDriver")) problem(m.text().slice(0, 400));
});
page.on("pageerror", (e) => problem(String(e).slice(0, 400)));

const taken = new Set();
/** A picture, the first time each kind of screen shows. */
const shot = async (name) => {
  if (taken.has(name)) return;
  taken.add(name);
  await page.screenshot({ path: join(shots, `${String(taken.size).padStart(2, "0")}-${name}.png`) });
};
const wait = (ms) => page.waitForTimeout(ms);
const tap = (label) => page.getByLabel(label, { exact: typeof label === "string" }).last().tap({ force: true, timeout: 3000 });
/** The bubble holding `emoji`, flicked up and to the left (-1), the right (1) or straight up (0). */
const flick = async (emoji, side) => {
  const at = await page.getByText(emoji, { exact: true }).last().boundingBox({ timeout: 3000 });
  if (!at) throw new Error(`no bubble with ${emoji} in it`);
  const touch = (type, dx, dy) => fingers.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: at.x + at.width / 2 + dx, y: at.y + at.height / 2 + dy, id: 1 }] });
  await touch("touchStart", 0, 0);
  for (let i = 1; i <= 8; i++) {
    await touch("touchMove", (side * 100 * i) / 8, (-140 * i) / 8);
    await wait(16);
  }
  await touch("touchEnd");
};
/** What can be read just now: everything that has at least begun to fade in. */
const words = () =>
  page.evaluate(() => {
    const clear = (el) => {
      let o = 1;
      for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
      return o;
    };
    const out = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.data.trim() && clear(n.parentElement) >= 0.4) out.push(n.data);
    return out.join(" ").replace(/\s+/g, " ");
  });
/** Waits until something is there to be read, and gives what `find` made of it; null when it never came. */
const until = async (find, ms = 9000) => {
  for (let i = 0; i < ms / 150; i++) {
    const found = find(await words());
    if (found) return found;
    await wait(150);
  }
  return null;
};
// The same answers every time, so two runs can be compared.
let seed = 11;
const chance = (of) => (seed = (seed * 48271) % 2147483647) / 2147483647 < of;
const right = () => chance(share);

/** Which story is on screen, found by its words. */
function onScreen(text) {
  const has = (...parts) => parts.every((p) => text.includes(p));
  const find = (stories, parts) => stories.find((s) => has(...parts(s)));
  for (const [kind, story] of [
    ["trio", find(deck.trios, (s) => [s.title, ...s.says.map((x) => x.text)])],
    ["warp", find(deck.warps, (s) => [s.say, "LOCK IN"])],
    ["claim", find(deck.claims, (s) => [s.say])],
    ["boss", find(deck.bosses, (s) => [s.title, s.intro, "TAKE IT ON"])],
  ])
    if (story) return { kind, story };
  return null;
}
/** The button once a story has been told. */
const DONE = /FLY ON|LAND IT|\bLAND\b|FLY TO THE BIG ONE/;
const landed = (text) => text.includes("WHAT YOU FLEW PAST");

const play = {
  async claim(s, stop) {
    const says = right() ? s.troo : !s.troo;
    // The star on the third stop, if it still can go on; and now and then Oo is heard out.
    if (stop === 3) await tap("Your gold star").catch(() => {});
    if (chance(0.4)) await wait(2300);
    await shot(/Psst/.test(await words()) ? "claim-tip" : "claim-ready");
    if (stop % 2) await flick(s.emoji, says ? 1 : -1);
    else await tap(says ? "Troo" : "Lie");
    await wait(450);
    await shot("claim-hit");
  },
  async trio(s) {
    const lie = s.says.findIndex((x) => x.lie);
    await tap(s.says[right() ? lie : (lie + 1) % 3].text);
    await wait(700);
    await shot("trio-hit");
  },
  async warp() {
    await tap(/^LOCK IN/);
    await wait(900);
    await shot("warp-flying");
  },
  async boss(s) {
    await tap("TAKE IT ON");
    let asked = 0;
    // Whatever it asks for next: an answer, a tap to go on, or the bomb thrown.
    for (let i = 0; i < 60; i++) {
      await wait(200);
      const text = await words();
      const step = s.steps[asked];
      if (DONE.test(text)) return;
      if (/TAP TO GO ON/.test(text)) {
        await shot(`boss-answer-${asked}`);
        await tap(/^(Next question|Go on)$/).catch(() => {});
        await wait(500);
      } else if (step && step.options.every((o) => text.includes(o)) && text.includes(step.ask)) {
        await wait(500);
        await shot(`boss-question-${asked + 1}${/THROW IT/.test(text) ? "-or-throw" : ""}`);
        if (/THROW IT/.test(text) && chance(0.5)) {
          await tap(/^Throw the truth bomb now/);
          asked = 9;
        } else {
          const says = right() ? step.right : 1 - step.right;
          if (asked === 1) await tap(step.options[says]);
          else await flick("🔍", says ? 1 : -1);
          asked++;
        }
        await wait(900);
      } else if (text.includes("💣")) {
        await wait(500);
        await shot("boss-last-throw");
        await flick("💣", 0).catch(() => {});
        await wait(900);
        await shot("boss-burst");
      }
    }
    throw new Error("it never ended");
  },
};

await page.goto(String(pathToFileURL(join(folder, "index.html"))));
await wait(1000);
await shot("settings");
await tap(/^Play Troolies/);
await until((t) => /FREE FLIGHT/.test(t));
await wait(1200);
await shot("home");
for (let flight = 1; flight <= Number(option("flights", "1")); flight++) {
  await tap(/^(FLY|NEW FLIGHT)$/);
  const flown = [];
  while (flown.length < 12) {
    const at = await until((t) => (landed(t) ? "landed" : onScreen(t)));
    if (at === "landed") break;
    if (!at) {
      problem(`lost after ${flown.length} stops:`, (await words()).slice(0, 300));
      await shot("lost");
      break;
    }
    flown.push(at.kind);
    await wait(700);
    await shot(at.kind);
    try {
      await play[at.kind](at.story, flown.length);
      if (!(await until((t) => DONE.test(t)))) throw new Error("its story never came");
      await wait(900);
      await shot(`${at.kind}-told`);
      await tap(/^(FLY ON|LAND|LAND IT|FLY TO THE BIG ONE)$/);
    } catch (e) {
      problem(`stuck at a ${at.kind}:`, String(e).slice(0, 200));
      await shot("stuck");
      break;
    }
    await wait(1000);
  }
  await wait(2500);
  await shot("landed");
  const [, score = "?", hit = "?", of = "?"] = (await words()).match(/([\d,]+) (\d) of (\d) right/) ?? [];
  console.log(`flight ${flight}: ${flown.join(", ")}: ${score} points, ${hit} of ${of} right`);
}
await browser.close();
console.log(problems ? `${problems} problem(s). Pictures: ${shots}` : `No problems. Pictures: ${shots}`);
process.exit(problems ? 1 : 0);
