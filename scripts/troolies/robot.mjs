/**
 * Plays whole flights of Troolies in a browser, as a check after a change (docs/troolies.md): it
 * flies in from Settings, answers every stop, and takes a picture of each kind of screen on the way.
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
const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, reducedMotion: process.argv.includes("--still") ? "reduce" : "no-preference" })).newPage();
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
  async claim(s) {
    await tap((right() ? s.troo : !s.troo) ? "Troo" : "Lie");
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
    await wait(650);
    for (const [i, step] of s.steps.entries()) {
      await shot(`boss-question-${i + 1}`);
      await tap(step.options[right() ? step.right : 1 - step.right]);
      await wait(700);
      await tap(/^(NEXT QUESTION|FINISH IT|FINISH)$/);
      await wait(650);
    }
    await wait(2600);
  },
};

await page.goto(String(pathToFileURL(join(folder, "index.html"))));
await wait(1000);
await shot("settings");
await tap(/^Play Troolies/);
await wait(2600);
await shot("home");
for (let flight = 1; flight <= Number(option("flights", "1")); flight++) {
  await tap(flight === 1 ? "FLY" : "FLY AGAIN");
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
      await play[at.kind](at.story);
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
