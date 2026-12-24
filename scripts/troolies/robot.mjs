/**
 * Plays whole flights of Troolies in a browser, as a check after a change (docs/troolies.md): it
 * flies in from Settings, answers every stop (some with a tap, some with a flick of the bubble), and
 * takes a picture of each kind of screen on the way.
 *
 *   node scripts/troolies/preview.mjs <folder> --debug
 *   node scripts/troolies/robot.mjs <folder> [--size=393x852] [--right=0.7] [--flights=1] [--still]
 *
 * `--right` is the share of stops it gets right, `--still` turns Reduce Motion on, and the pictures
 * go in <folder>/shots. It needs Playwright and its browser (Claude Code's cloud sessions have both;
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
const deck = JSON.parse(readFileSync(fileURLToPath(new URL("../../mobile/src/lib/troolies/deck.json", import.meta.url)), "utf8"));
const shots = join(folder, "shots");
mkdirSync(shots, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, reducedMotion: process.argv.includes("--still") ? "reduce" : "no-preference" });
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
const words = async () => (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ");
// The same answers every time, so two runs can be compared.
let seed = 11;
const right = () => (seed = (seed * 48271) % 2147483647) / 2147483647 < share;

/** Which story is on screen, found by its words. */
function onScreen(text) {
  const has = (...parts) => parts.every((p) => text.includes(p));
  const find = (stories, parts) => stories.find((s) => has(...parts(s)));
  for (const [kind, story] of [
    ["trio", find(deck.trios, (s) => [s.title, ...s.says.map((x) => x.text)])],
    ["warp", find(deck.warps, (s) => [s.say])],
    ["claim", find(deck.claims, (s) => [s.say])],
    ["boss", find(deck.bosses, (s) => [s.title, s.intro])],
  ])
    if (story) return { kind, story };
  return null;
}

const play = {
  async claim(s, stop) {
    const says = right() ? s.troo : !s.troo;
    if (stop % 2) await flick(s.emoji, says ? 1 : -1);
    else await tap(says ? "Troo" : "Lie");
    await wait(500);
    await shot("claim-hit");
    await wait(1500);
  },
  async trio(s) {
    const lie = s.says.findIndex((x) => x.lie);
    await tap(s.says[right() ? lie : (lie + 1) % 3].text);
    await wait(2300);
  },
  async warp() {
    await tap(/^LOCK IN/);
    await wait(900);
    await shot("warp-flying");
    await wait(2300);
  },
  async boss(s) {
    await tap("TAKE IT ON");
    await wait(900);
    let hits = 0;
    for (const [i, step] of s.steps.entries()) {
      await shot(`boss-question-${i + 1}`);
      const ok = right();
      if (ok) hits++;
      const says = ok ? step.right : 1 - step.right;
      if (i === 1) await tap(step.options[says]);
      else await flick("🔍", says ? 1 : -1);
      await wait(1700);
      await shot(`boss-answer-${i + 1}`);
      await tap(/^(Next question|Go on)$/);
      await wait(900);
    }
    // Two are enough: then the last throw is yours.
    if (hits >= 2) {
      await wait(400);
      await shot("boss-last-throw");
      await flick("💣", 0);
      await wait(900);
      await shot("boss-burst");
    }
    await wait(2900);
  },
};

await page.goto(String(pathToFileURL(join(folder, "index.html"))));
await wait(1000);
await shot("settings");
await tap(/^Play Troolies/);
await wait(2600);
await shot("home");
for (let flight = 1; flight <= Number(option("flights", "1")); flight++) {
  await tap(flight === 1 ? "FLY" : "FLY 8 MORE");
  await wait(1500);
  const flown = [];
  while (flown.length < 12) {
    const text = await words();
    if (text.includes("WHAT YOU FLEW PAST")) break;
    const at = onScreen(text);
    if (!at) {
      problem(`lost after ${flown.length} stops:`, text.slice(0, 300));
      await shot("lost");
      break;
    }
    flown.push(at.kind);
    await shot(at.kind);
    try {
      await play[at.kind](at.story, flown.length);
      await shot(`${at.kind}-told`);
      await tap(/^(FLY ON|LAND|LAND IT|FLY TO THE BIG ONE)$/);
    } catch (e) {
      problem(`stuck at a ${at.kind}:`, String(e).slice(0, 200));
      await shot("stuck");
      break;
    }
    await wait(1500);
  }
  await wait(1500);
  await shot("landed");
  const [, score = "?", hit = "?"] = (await words()).match(/([\d,]+) (\d) of 8 right/) ?? [];
  console.log(`flight ${flight}: ${flown.join(", ")}: ${score} points, ${hit} of 8 right`);
}
await browser.close();
console.log(problems ? `${problems} problem(s). Pictures: ${shots}` : `No problems. Pictures: ${shots}`);
process.exit(problems ? 1 : 0);
