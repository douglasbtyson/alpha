/**
 * Plays whole flights of Troolies in a browser, as a check after a change (docs/troolies.md): it
 * flies in from Settings, answers every stop (some with a tap, some with a flick of the bubble), and
 * takes a picture of each kind of screen on the way.
 *
 *   node scripts/troolies/preview.mjs <folder> --debug
 *   node scripts/troolies/robot.mjs <folder> [--size=393x852] [--right=0.7] [--flights=1] [--day=2027-01-04] [--flown=12] [--payback] [--table=4] [--pass [--steal]] [--faceoff] [--rush] [--around] [--week] [--stray] [--text=1.25] [--still]
 *
 * `--right` is the share of stops it gets right. `--day` plays as if it were that day, by someone who
 * has flown for twelve days before (`--flown`: or for how many), so the day's planet has its own rule and route, Oo has tips to give, and
 * there's a Chicken or Egg and mostly a Fix the Fib, or on a Friday a Your Turn to Lie, and on Sunday, Tuesday and Thursday a
 * Smells Fishy and a Twisted (without it, it's someone's very first flight). From `--flown=14` on they've met a few Big Ones
 * too, so on Monday, Wednesday and Saturday there's a Tall Tale; and from `--flown=21` on, forty Troo or Lies, which have
 * their second punch lines when they come back.
 * `--week` has a week that's over waiting for them, and sees that through before the first flight (it needs a `--day`). `--stray` waits on the
 * title screen for something to drift by, pops it, and opens the story it's from.
 * `--flights` more than one goes on with Free Flights, the first of them with `--payback` to what fooled someone who has missed a few (it needs a `--day`), `--table` plays Lie to the Table after them, with that many people, `--pass` Pass the Lie, for two (with `--steal` the last lie gets by), `--faceoff` a Face-Off, with two hands, `--rush` a Rush until the time runs out, and `--around` looks around My Sky and Oo's looks. `--text` grows its text, as an
 * iPhone set to larger text does (the game lets it grow by a quarter at most). `--still` turns Reduce Motion on,
 * and the pictures go in <folder>/shots. `--iphone` plays on the stand-in iPhone in place of a browser (phone/page.mjs). It needs Playwright and its browser (Claude Code's cloud sessions have both;
 * elsewhere: npm install --no-save playwright, then npx playwright install chromium). It ends with
 * an error if a stop can't be played, or if the page reports a problem.
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const { chromium } = process.argv.includes("--iphone") ? await import("./phone/page.mjs") : createRequire(import.meta.url)("playwright");
const folder = resolve(process.argv[2] ?? ".");
const option = (name, normal) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? normal;
const [width, height] = option("size", "393x852").split("x").map(Number);
const share = Number(option("right", "0.7"));
const day = option("day", null);
const before = Number(option("flown", "12"));
const payback = process.argv.includes("--payback");
const steal = process.argv.includes("--steal");
const weekEnds = process.argv.includes("--week");
/** What fooled whoever plays: a couple of each kind, and more than enough Troo or Lies. */
const missed = () => [...deck.claims.filter((s) => !s.months).slice(40, 64), ...deck.trios.slice(20, 23), ...deck.warps.slice(20, 23), ...deck.guesses.slice(20, 23), ...deck.bosses.slice(-3)].map((s) => s.id);
// (The stories it was built with: those in the project may have been edited since.)
const built = join(folder, "stories");
const read = (file) => JSON.parse(readFileSync(existsSync(built) ? join(built, `${file}.json`) : fileURLToPath(new URL(`../../mobile/src/lib/troolies/${file}.json`, import.meta.url)), "utf8"));
const deck = read("deck");
// (Told the other way around, as those that come back sometimes are, a Troo or Lie has the opposite answer.)
const claims = deck.claims.flatMap((s) => [s, { ...s, say: s.flip.say, troo: !s.troo }]);
// (And one of a Pop the Lie's statements may be a card of its own, in a Rush.)
const cards = deck.trios.flatMap((s) => s.says.map((x) => ({ ...s, say: x.alone ?? x.text, troo: !x.lie, alone: true })));
// (And a Big One they've met has three other questions.)
const bosses = deck.bosses.flatMap((s) => (s.again ? [s, { ...s, ...s.again }] : [s]));
// The bits of each Fix the Fib as they're said, and which one is bent.
const fibs = deck.claims
  .filter((s) => s.fib)
  .map((s) => {
    const bits = s.fib.say.match(/\[[^\]]*\]/g).map((x) => x.slice(1, -1));
    return { ...s, bits: bits.map((x) => x.split("|")[0]), bent: bits.findIndex((x) => x.includes("|")) };
  });
// The bits of each Your Turn to Lie, and which one gets by.
const bends = deck.claims
  .filter((s) => s.fib?.bend || s.bend)
  .map((s) => {
    const bits = (s.fib?.bend ?? s.bend.say).match(/\[[^\]]*\]/g).map((x) => x.slice(1, -1).split("|"));
    return { ...s, bits: bits.map(([_lie, so]) => so), by: bits.findIndex(([_lie, _so, said]) => /^[a-z]+: /.test(said)) };
  });
// The wheels of each Twisted: what's wrong on it to begin with, what's so, and the other thing that's left on it.
const locks = deck.claims
  .filter((s) => s.fib?.bend || s.bend)
  .map((s) => ({ ...s, wheels: (s.fib?.bend ?? s.bend.say).match(/\[[^\]]*\]/g).map((x) => x.slice(1, -1).split("|")).map(([wrong, so, _said, other]) => ({ wrong, so, other })) }));
// Each Tall Tale's lines, as they're told when they're so and when they're not.
const tales = deck.bosses
  .filter((s) => s.tale)
  .map((s) => ({ ...s, lines: s.tale.lines.map(({ say }) => ({ so: say.replace(/\[([^|\]]*)\|([^\]]*)\]/, "$2"), lie: say.includes("|") ? say.replace(/\[([^|\]]*)\|([^\]]*)\]/, "$1") : null })) }));
// The bits of each Smells Fishy's post, by what VoiceOver calls them, and which ones give it away.
const posts = Object.entries(read("posts")).map(([id, p]) => ({
  ...deck.claims.find((s) => s.id === id),
  rumor: p.rumor,
  bits: [
    { ...p.who, name: `${p.who.text}, ${p.who.at.replaceAll("~", " ")}` },
    ...[p.when, p.open, p.push].map((b) => ({ ...b, name: b.text })),
    ...p.drawn.filter((d) => !d.free).map((d) => ({ ...d, name: (d.aloud ?? d.is).replace(/^./, (c) => c.toUpperCase()) })),
    p.link ? { ...p.link, name: `Link: ${p.link.text}` } : { ...p.reply, name: `${p.reply.by} answered: ${p.reply.text}` },
  ],
}));
// A Chicken or Egg's names, as they stand on their plates.
const plate = (name) => name.replace(/^([“‘]?)([a-z])/, (_m, q, c) => q + c.toUpperCase());
const text = option("text", "");
const shots = join(folder, "shots", [day ?? "first", before === 12 ? "" : `after${before}`, option("size", ""), text].filter(Boolean).join("-"));
mkdirSync(shots, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, reducedMotion: process.argv.includes("--still") ? "reduce" : "no-preference" });
if (day)
  await context.addInitScript(([today, flown, heard, known, popped, missed, weekEnds]) => {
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
    const ago = (days) => new Real(Real.parse(`${today}T12:00:00Z`) - days * 864e5).toISOString().slice(0, 10);
    const before = ago(1);
    const met = Object.fromEntries([...(flown < 14 ? [] : heard.map((id) => [id, { n: 1, ok: 1, last: ago(12) }])), ...(flown < 21 ? [] : known.map((id) => [id, { n: 1, ok: 1, last: ago(16) }])), ...popped.map((id, i) => [id, { n: 1, ok: i % 4 ? 1 : 0, last: ago(19) }]), ...missed.map((id) => [id, { n: 1, ok: 0, last: ago(20) }])]);
    // Last week, from its Sunday on: five days flown, in which Troo or Lies stood out, or Time Warps, by the week.
    const of = ago(7 + new Real(`${today}T12:00:00Z`).getUTCDay());
    const inWeek = [0, 1, 3, 4, 6].map((n) => new Real(Real.parse(`${of}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10));
    const odd = (Real.parse(of) / 6048e5) % 2 >= 1;
    const past = { of, flights: 6, free: 1, dark: 0, perfect: 0, right: [31, 45], kinds: { claim: [12, 20], warp: odd ? [6, 6] : [3, 6], trio: [3, 5], eggs: [2, 4], boss: [5, 8], twisted: [1, 2] }, troo: odd ? [10, 20] : [17, 20], first: 0, stars: [2, 4], bluffs: [1, 2], stuck: [1, 2], longest: 6, even: 0, fell: { stretched: 2 } };
    const weeks = weekEnds ? { weeks: { now: null, past, told: null, been: ["sport", "traveler", "believer", "friend", "sport", "calculator", "egghead"] } } : {};
    const flownOn = Object.fromEntries([...(weekEnds ? inWeek.map((d, i) => [d, { score: 1200 + 650 * i, lit: 2, grid: "🟢⚫" }]) : []), [before, { score: 2100, lit: 2, grid: "🟢⚫" }]]);
    localStorage.setItem("troonooz.troolies", JSON.stringify({ v: 1, met, ...weeks, days: flownOn, streak: { n: 1, last: before, best: 1 }, points: 2100, best: { flight: 2100, rush: 150, rushRight: 3 }, flights: flown, looks: ["cap"], seen: 1, hints: { claim: true, trio: true, warp: true, boss: true } }));
  }, [day, before, tales.slice(0, 5).map((s) => s.id), locks.filter((s) => !s.months).slice(0, 40).map((s) => s.id), process.argv.includes("--rush") ? deck.trios.filter((s) => !s.months).slice(0, Math.min(before, 24)).map((s) => s.id) : [], payback ? missed() : [], weekEnds]);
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
/** The same, by what's written on it. */
const press = (says) => page.getByText(says, { exact: typeof says === "string" }).last().tap({ force: true, timeout: 3000 });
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
/** A finger dragged `dx` points across the middle of the screen, slowing to a stop before it lifts. */
const dragBy = async (dx) => {
  const x = dx < 0 ? width - 40 : 40;
  const touch = (type, to) => fingers.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: to, y: height * 0.6, id: 1 }] });
  await touch("touchStart", x);
  for (let i = 1; i <= 14; i++) {
    await touch("touchMove", x + dx * (1 - (1 - i / 14) ** 2));
    await wait(16);
  }
  for (let i = 1; i <= 3; i++) {
    await touch("touchMove", x + dx + i * 0.3);
    await wait(50);
  }
  await touch("touchEnd");
};
/** The answer card flicked up and away, by a finger that stays on the glass a while after (ms). */
const flickUp = async (linger) => {
  const touch = (type, dy) => fingers.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: width / 2, y: height * 0.62 + dy, id: 1 }] });
  await touch("touchStart", 0);
  for (let i = 1; i <= 8; i++) {
    await touch("touchMove", (-150 * i) / 8);
    await wait(16);
  }
  await wait(linger);
  await touch("touchEnd");
};
/** On from a card that somebody else reads along with: by its button (`on`, what's on it or how that starts), or by a flick of the card itself, with a thumb that lingers. */
const onFrom = async (on, flicked) => {
  if (flicked) {
    await flickUp(700);
    // (One with more under its fade scrolls in place of that.)
    if (await until((t) => !t.includes(on), 1500)) return;
  }
  await press(new RegExp(on));
};
/** A finger kept on an arrow until `enough` says so, or for three seconds. */
const holdDown = async (label, enough) => {
  const at = await page.getByLabel(label, { exact: true }).last().boundingBox({ timeout: 3000 });
  if (!at) throw new Error(`nothing called ${label}`);
  const touch = (type) => fingers.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: at.x + at.width / 2, y: at.y + at.height / 2, id: 1 }] });
  await touch("touchStart");
  for (let i = 0; i < 30 && !(await enough()); i++) await wait(100);
  await touch("touchEnd");
};
/** What can be read just now: everything that has at least begun to fade in. (Without the unseen joiners in "Pac-Man": lib/troolies/quotes.ts.) */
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
    return out.join(" ").replace(/\u2060/g, "").replace(/\s+/g, " ");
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
    ["guess", find(deck.guesses, (s) => [s.say, "LOCK IN"])],
    ["fib", find(fibs, (s) => ["FIX THE FIB", ...s.bits])],
    ["bend", find(bends, (s) => ["YOUR TURN TO LIE", ...s.bits])],
    ["twisted", find(locks, (s) => ["TWISTED", ...s.wheels.map((w) => w.wrong)])],
    ["eggs", find(deck.eggs, (s) => ["WHICH CAME FIRST?", plate(s.first.name), plate(s.then.name)])],
    ["fishy", find(posts, (s) => ["SMELLS FISHY", s.rumor])],
    ["tale", find(tales, (s) => ["TALL TALE", s.tale.opens])],
    ["claim", find(claims, (s) => [s.say])],
    ["boss", find(bosses, (s) => [s.title, s.intro, "TAKE IT ON"])],
  ])
    if (story) return { kind, story };
  return null;
}
/** The room an iPhone of that size keeps at its top and bottom: one with a Home button, or without. */
const room = (height < 700 ? "?top=20&bottom=0" : "?top=59&bottom=34") + (text && `&text=${text}`);
/** The button once a story has been told. */
const DONE = /FLY ON|LAND IT|\bLAND\b|FLY TO THE BIG ONE/;
const landed = (text) => text.includes("WHAT YOU FLEW PAST");

const play = {
  async claim(s, stop) {
    const says = right() ? s.troo : !s.troo;
    // The star on the third stop, if it still can go on; elsewhere Oo is asked, now and then, if it's offering.
    if (stop === 3) await tap("Your gold star").catch(() => {});
    else if (chance(0.6) && /Ask me/.test(await words())) {
      await tap("Ask Oo").catch(() => {});
      await wait(1500);
    }
    await shot(/Psst/.test(await words()) ? "claim-tip" : "claim-ready");
    if (stop % 2) await flick(s.emoji, says ? 1 : -1);
    else await tap(says ? "Troo" : "Lie");
    await wait(450);
    await shot("claim-hit");
    // Oo may stop it to ask if it's sure: then the same again, or the other one.
    if (await until((t) => /Same answer, or switch\?/.test(t), 900)) {
      await shot("claim-sure");
      await wait(900);
      const then = chance(0.5) ? says : !says;
      if (stop % 2) await flick(s.emoji, then ? 1 : -1);
      else await tap(then ? "Troo" : "Lie");
      await wait(450);
      await shot("claim-sure-hit");
    }
  },
  async trio(s) {
    const lie = s.says.findIndex((x) => x.lie);
    await tap(s.says[right() ? lie : (lie + 1) % 3].text);
    await wait(700);
    await shot("trio-hit");
  },
  async fib(s) {
    // Sometimes at once; or a true bit first, and then the fib, or another true one.
    const hit = (bit) => page.getByRole("button", { name: s.bits[bit], exact: true }).first().tap({ force: true, timeout: 3000 });
    const others = s.bits.map((_x, i) => i).filter((i) => i !== s.bent);
    const wins = right();
    if (!wins || chance(0.4)) {
      await hit(others[0]);
      if (!(await until((t) => /One more tap/.test(t)))) throw new Error("it never gave a second tap");
      await wait(500);
      await shot("fib-true-bit");
    }
    await hit(wins ? s.bent : others[1]);
    await wait(750);
    await shot(wins ? "fib-fixed" : "fib-missed");
  },
  async bend(s) {
    // Sometimes at once; or one that Oo catches first, and then the one that gets by, or the other odd one.
    const tell = async (bit) => {
      await page.getByRole("button", { name: s.bits[bit], exact: true }).last().tap({ force: true, timeout: 3000 });
      await wait(420);
      await shot("bend-bent");
      await tap("Tell Oo");
      await wait(900);
      await shot("bend-listening");
    };
    const others = s.bits.map((_x, i) => i).filter((i) => i !== s.by);
    const wins = right();
    if (!wins || chance(0.4)) {
      await tell(others[0]);
      if (!(await until((t) => /ONE MORE TRY/.test(t)))) throw new Error("it never gave another try");
      await wait(500);
      await shot("bend-caught");
    }
    await tell(wins ? s.by : others[1]);
    if (!wins && !(await until((t) => /THE ONE THAT WORKS/.test(t)))) throw new Error("it never showed the one that works");
    await wait(wins ? 2100 : 700);
    await shot(wins ? "bend-bought" : "bend-busted");
  },
  async twisted(s) {
    // All three turned right at once, or on the second or the third try; or never.
    const dial = (name) => page.getByRole("button", { name, exact: true }).last();
    const nth = right() ? 1 + Math.floor(Math.random() * 3) : 4;
    await shot("twisted-new");
    for (const w of s.wheels) {
      await dial(`${w.wrong}, wrong`).tap({ force: true, timeout: 3000 });
      await wait(120);
      await shot("twisted-turning");
      await wait(400);
    }
    // (One more of them right each time, so no try is made twice; or the last time only another one, and it was never close.)
    const close = chance(0.6);
    for (let n = 1; n <= Math.min(nth, 3); n++) {
      for (const [i, w] of s.wheels.entries()) {
        const [want, not] = n === nth || (n === 3 && !close ? i === 1 : i < n - 1) ? [w.so, w.other] : [w.other, w.so];
        if (await dial(want).count()) continue;
        await dial(not).tap({ force: true, timeout: 3000 });
        await wait(400);
      }
      await shot("twisted-ready");
      await tap("Lock it in");
      await wait(560);
      await shot("twisted-listening");
      const says = n === nth ? "CLICK!" : n === 3 ? (close ? "SO CLOSE" : "STILL TWISTED") : ["NONE RIGHT", "1 OF 3"][n - 1];
      if (!(await until((t) => t.includes(says), 6000))) throw new Error(`it never said ${says}`);
      await wait(500);
      await shot(n === nth ? "twisted-open" : n === 3 ? "twisted-jammed" : "twisted-counted");
    }
  },
  async fishy(s) {
    // One wrong tap on the way, sometimes; or three, and it's everywhere.
    const fine = s.bits.filter((b) => !b.fishy);
    const wins = right();
    const off = wins ? Number(chance(0.4)) : 3;
    await wait(700);
    await shot("fishy-ready");
    const order = wins ? [...fine.slice(0, off), ...s.bits.filter((b) => b.fishy)] : [fine[0], s.bits.find((b) => b.fishy), ...fine.slice(1, 3)];
    for (const b of order) {
      await tap(b.name);
      await wait(330);
      await shot(b.fishy ? "fishy-caught" : "fishy-fine");
      await wait(500);
    }
    if (!(await until((t) => (wins ? /ALL THREE!/ : /IT’S EVERYWHERE/).test(t), 2000))) throw new Error("it never ended");
    await shot(wins ? "fishy-school" : "fishy-everywhere");
  },
  async tale(s) {
    // Every lie called, and now and then a true line too; or it's all believed; or what's true is called a lie, until Oo has had enough.
    const button = (name) => page.getByRole("button", { name, exact: true, disabled: false }).last().tap({ force: true, timeout: 9000 });
    const wins = right();
    const heckles = !wins && chance(0.5);
    let doubts = wins ? Number(chance(0.3)) : 0;
    let wrong = 0;
    await shot("tale-fire");
    await button("I’M LISTENING");
    for (const [i, line] of s.lines.entries()) {
      const told = await until((t) => (line.lie && t.includes(line.lie) ? "lie" : t.includes(line.so) ? "so" : null));
      if (!told) throw new Error("the next line never came");
      const doubt = told === "so" && doubts-- > 0;
      const call = wins ? told === "lie" || doubt : heckles && told === "so";
      await wait(300);
      await shot(i ? "tale-told" : "tale-telling");
      await button(call ? "LIAR!" : i === s.lines.length - 1 ? "I buy it" : "Go on");
      if (!call) continue;
      await wait(500);
      await shot(told === "lie" ? "tale-caught" : "tale-doubted");
      // (Twice, and it won't tell the rest.)
      if (told === "so" && ++wrong === 2) break;
    }
    if (!(await until((t) => /GOT BY YOU|EVERY WORD WAS TRUE|NO MORE STORY/.test(t) || DONE.test(t), 9000))) throw new Error("it never ended");
    await shot(wins ? "tale-won" : heckles ? "tale-quit" : "tale-got-by");
  },
  async eggs(s) {
    const pick = right() ? s.first : s.then;
    await shot("eggs-ready");
    await page.getByRole("button", { name: plate(pick.name), exact: true }).last().tap({ force: true, timeout: 3000 });
    await wait(1100);
    await shot("eggs-shaking");
    if (!(await until((t) => /YEARS? APART/.test(t) && t.includes(String(s.first.year).replace(/0/g, "O")) , 6000))) throw new Error("they never both hatched");
    await shot("eggs-hatched");
  },
  async warp(s) {
    // As on the Ballpark: now and then right at once, mostly with its second shot, once it's been told which way to go.
    const reach = Math.max(2, Math.round((s.to - s.from) * 0.06));
    const per = Math.max(4.2, Math.min(11, 330 / (s.to - s.from)));
    const shown = async () => Number(((await words()).match(/LOCK IN ([\dO]{4})/)?.[1] ?? "").replace(/O/g, "0"));
    const to = async (year) => {
      for (let i = 0; i < 24; i++) {
        const left = (year - (await shown())) * per;
        if (Math.abs(left) < per / 2) return;
        const arrow = left > 0 ? "One year later" : "One year earlier";
        // Half the time it sets off with an arrow held down, and lifts its finger a little before it's there.
        if (!i && Math.abs(left) > 60 && chance(0.5)) {
          const from = await shown();
          await holdDown(arrow, async () => Math.abs(year - (await shown())) < 6);
          await wait(260);
          if ((await shown()) === from) problem(`"${arrow}", held down, didn't turn the dial`);
        }
        // (A finger that hardly moves doesn't turn the dial: the last year or two are the arrows'.)
        else if (Math.abs(left) < 12) await tap(arrow);
        else await dragBy(-Math.max(80 - width, Math.min(width - 80, left)));
        await wait(260);
      }
      throw new Error(`the dial never got to ${year}`);
    };
    const wins = right();
    // The side with more room: the first shot is far enough out that a second one there can still be wrong.
    const side = s.year - s.from > s.to - s.year ? -1 : 1;
    if (!wins || chance(0.7)) {
      await to(s.year + side * (reach * 2 + 4));
      await shot("warp-dial");
      await tap(/^LOCK IN/);
      if (!(await until((t) => /One more shot/.test(t)))) throw new Error("it never said which way to go");
      await wait(700);
      await shot("warp-called");
      // (LOCK IN is there again once LATER! or EARLIER! has gone, and the dial has been moved from the year that was out.)
      await wait(1500);
      if (/LOCK IN/.test(await words())) problem("a year that was out can be locked in again");
      await tap(side < 0 ? "One year later" : "One year earlier");
      await wait(260);
    }
    await to(wins ? s.year : s.year + side * (reach + 2));
    await tap(/^LOCK IN/);
    await wait(900);
    await shot("warp-flying");
  },
  async guess(s) {
    // Now and then right at once; mostly it's told which way to go first, and gets it (or doesn't) with its second shot.
    let at = Math.log10(s.from);
    const real = Math.log10(s.n);
    const to = async (v) => {
      for (let left = (v - at) * 132; Math.abs(left) > 1; ) {
        const step = Math.max(80 - width, Math.min(width - 80, left));
        await dragBy(-step);
        await wait(150);
        left -= step;
      }
      at = v;
    };
    const wins = right();
    if (!wins || chance(0.7)) {
      const low = real - at > 1.2;
      await to(real + (low ? -0.8 : 0.8));
      await shot("guess-dial");
      await tap(/^LOCK IN/);
      if (!(await until((t) => /One more shot/.test(t)))) throw new Error("it never said which way to go");
      await wait(700);
      await shot("guess-called");
      // (LOCK IN is there again once HIGHER! or LOWER! has gone, and the dial has been moved from the number that was out.)
      await wait(1500);
      if (/LOCK IN/.test(await words())) problem("a number that was out can be locked in again");
      await tap(low ? "A little more" : "A little less");
      await wait(300);
      at += low ? Math.log10(2) : -Math.log10(2);
    }
    if (wins) await to(real);
    await tap(/^LOCK IN/);
    await wait(900);
    await shot("guess-flying");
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
          // (With three answers the first is straight ahead, and the other two on either side of the way to it.)
          const { options } = step;
          const wrong = options.map((_, i) => i).filter((i) => i !== step.right);
          const says = right() ? step.right : wrong[chance(0.5) ? 0 : wrong.length - 1];
          if (asked === 1) await tap(options[says]);
          else await flick("🔍", options.length === 3 ? [0, -1, 1][says] : says ? 1 : -1);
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

/**
 * Lie to the Table with `people` at it: everybody reads their three, more or fewer fall for the lie, the
 * dare is done every other time, and in the last lap they make something up about themselves.
 */
async function table(people) {
  await tap(/^Play together/);
  await until((t) => /One phone is enough/.test(t));
  await wait(900);
  await shot("together");
  await tap(/^Lie to the Table/);
  await until((t) => /PICK A HAT/.test(t));
  await wait(900);
  const hats = ["The Pilot", "The Pirate", "The Clown", "The Astronaut", "The Detective", "The Diva", "The Mustache", "The Professor"].slice(0, people);
  for (const hat of hats) await tap(hat);
  await wait(300);
  await shot("table-hats");
  await press(/^DEAL/);
  // (A button that goes on doesn't take a tap at once: the last one may have been meant for the screen before.)
  const go = async (says, ready = 1100) => {
    if (!(await until((t) => t.includes(says)))) throw new Error(`${says} never came`);
    await wait(ready);
    await press(says);
  };
  for (let turn = 0; turn < 24; turn++) {
    await until((t) => /THAT’S ME/.test(t));
    await wait(900);
    await shot("table-pass");
    await go("THAT’S ME", 0);
    const own = /NO SCRIPT/.test(await until((t) => /FOR YOUR EYES ONLY|NO SCRIPT/.exec(t)?.[0]));
    const as = own ? "table-own" : "table";
    await wait(600);
    if (own) await page.getByRole("radio").nth(turn % 4).tap({ force: true });
    await wait(400);
    await shot(`${as}-secret`);
    await go(own ? "I’M READY" : "GOT IT", 0);
    await wait(900);
    await shot(`${as}-read`);
    await go("TIME TO VOTE", 2300);
    await wait(900);
    await shot(`${as}-vote`);
    if (people === 2) await page.getByLabel(new RegExp(`^${1 + (turn % 3)}\\. `)).last().tap({ force: true });
    else {
      await go("COUNT TO THREE", 0);
      await go("BURN THE LIE");
    }
    if (!(await until((t) => /NUMBER \d!|NO LIE AT ALL!/.test(t)))) throw new Error("it never burned");
    await wait(900);
    await shot(`${as}-burned`);
    if (own) await go(people === 2 ? "NOW I KNOW" : "WHO GOT FOOLED?");
    await until((t) => /WHO GOT FOOLED\?.*NOBODY|FOOLED YOU|NOT FOOLED/.test(t));
    await wait(1000);
    if (people > 2) for (const hat of hats.filter((_, i) => i !== turn % people).slice(0, turn % 3)) await tap(hat);
    if (!own && turn % 2) await press("WE SAW IT?");
    await wait(200);
    await shot(`${as}-count`);
    await press(/^(NOBODY|ALL OF THEM|JUST THAT ONE|THOSE \d|SO WHAT’S TRUE\?|NEXT)$/);
    if (!own) {
      const on = await until((t) => /PASS IT ON|WHAT’S NEXT/.exec(t)?.[0]);
      await wait(2500);
      await shot("table-told");
      await onFrom(on, turn % 2);
      if (on !== "PASS IT ON") {
        await until((t) => /WE’RE IN/.test(t));
        await wait(1200);
        await shot("table-last-lap");
        await go("WE’RE IN", 0);
      }
    }
    if (await until((t) => (/THAT’S ME/.test(t) ? "on" : /THE CROWN GOES TO/.test(t) ? "over" : null)) === "over") break;
  }
  if (!(await until((t) => /THE CROWN GOES TO/.test(t)))) throw new Error("nobody got the crown");
  // (From the last place up: with eight of you that takes a while.)
  await until((t) => /PLAY AGAIN/.test(t) && /\d POINTS?/.test(t));
  await wait(1500);
  await shot("table-crown");
  console.log(`a table of ${people}:`, (await words()).match(/THE CROWN GOES TO.*?(\d+ POINTS?( EACH)?)/)?.[1]);
}

/**
 * Pass the Lie: every kind of lie there is, and every way to take it. After six turns one of them is one
 * lie ahead, and has two tries at the last one: they need both, or, with `--steal`, that's not enough.
 */
const PASSED = [
  ["joke", ["finds it"], "THAT’S THE LIE"],
  ["plain", ["burns another bit"], "THIS WAS THE LIE"],
  ["own", ["finds it"], "THAT’S THE LIE"],
  ["none", ["burns another bit"], "THERE WAS NONE"],
  ["own", ["believes it"], "THIS WAS THE LIE"],
  ["own", ["finds it"], "THAT’S THE LIE"],
  steal ? ["own", ["believes it", "burns another bit"], "THIS WAS THE LIE"] : ["none", ["burns another bit", "believes it"], "ALL TRUE"],
];
async function passTheLie() {
  await tap(/^Play together/);
  await until((t) => /One phone is enough/.test(t));
  await wait(900);
  await tap(/^Pass the Lie/);
  await until((t) => /LIES FIRST/.test(t));
  await wait(1200);
  await shot("pass-hats");
  await press(/LIES FIRST/);
  const go = async (says) => {
    if (!(await until((t) => t.includes(says)))) throw new Error(`${says} never came`);
    await wait(1200);
    await press(says);
  };
  // The three bits, by what they say.
  const bits = async (but) => (await page.getByRole("button").evaluateAll((all) => all.map((x) => x.getAttribute("aria-label")).filter(Boolean))).filter((x) => !but.test(x)).slice(-3);
  const OTHERS = /^(Leave|Write|Change|PASS IT ON|BURN IT|Play Troolies|Look ahead)/;
  for (const [turn, [lie, guesses, came]] of PASSED.entries()) {
    if (turn === 6 && !(await until((t) => /ONE LAST LIE/.test(t) && /gets two tries/.test(t)))) throw new Error("there's no last lie");
    if (turn === 6) await shot("pass-last");
    await go("NOBODY’S LOOKING");
    await until((t) => /IT’S ALL TRUE|YOUR OWN WORDS/.test(t));
    await wait(1200);
    await shot("pass-bend");
    const at = turn % 3;
    const so = (await bits(OTHERS))[at];
    // (In their own words, before the last lap: the pen comes out first, and then the bit to write over.)
    if (lie === "own" && turn < 4) {
      await tap("Write my own lie");
      await wait(500);
    }
    await (lie === "none" ? tap("Leave it all true") : tap(so));
    await wait(600);
    // (A second tap, for the plainer lie behind the joke; where there's none, it's the truth again.)
    if (lie === "plain") {
      await tap(/, bent$/);
      await wait(600);
      if (!/SNEAKY/.test(await words())) await tap(so);
      await wait(600);
    }
    if (lie === "own") {
      const field = page.getByPlaceholder("Your very own lie");
      // (What's so is no lie, and it says so.)
      await field.fill(so);
      await wait(300);
      if (!/That’s still true/.test(await words())) problem("the truth passes for a lie:", so);
      await field.fill(["a goat named Kevin", "my grandma’s basement", "seventeen angry ducks"][turn % 3]);
      await wait(300);
      await shot("pass-write");
      await field.press("Enter");
      await wait(900);
    }
    await shot("pass-bent");
    await go("PASS IT ON");
    if (turn === 6) await shot("pass-tries");
    await go("THAT’S ME");
    for (const [n, guess] of guesses.entries()) {
      await until((t) => /ONE LIE, OR NONE|THERE IS A LIE/.test(t) && !/tr(y|ies) left\./.test(t));
      await wait(1200);
      if (!n) await shot("pass-find");
      if (guess === "believes it") await press("It’s all true");
      else await tap((await bits(OTHERS))[guess === "finds it" ? at : (at + 1) % 3]);
      await wait(400);
      await shot("pass-sure");
      await go(guess === "believes it" ? "I BELIEVE YOU" : "BURN IT");
      if (n + 1 < guesses.length && !(await until((t) => /One try left\./.test(t)))) throw new Error("there's no second try");
      if (n + 1 < guesses.length) await shot("pass-again");
    }
    if (!(await until((t) => t.includes(came)))) throw new Error(`${came} never came`);
    await wait(700);
    await shot("pass-burned");
    const on = turn < 5 ? "MY TURN TO LIE" : turn < 6 ? "ONE LAST LIE" : "THE CROWN, PLEASE";
    await until((t) => t.includes(on) && t.includes("unused lies"));
    await wait(2600);
    await shot("pass-told");
    await onFrom(on, turn % 2);
  }
  if (!(await until((t) => /THE CROWN GOES TO/.test(t) && /PLAY AGAIN/.test(t) && (steal ? /STOLEN WITH ONE LAST LIE/ : /\d POINTS?/).test(t)))) throw new Error("nobody got the crown");
  await wait(2600);
  await shot("pass-crown");
  if (height > 600) {
    if (!(steal ? /THE WINNING LIE/ : /HALL OF SHAME/).test(await words())) problem("no lie was framed");
    // The others hang behind it.
    const first = await words();
    await tap("Another one");
    await wait(900);
    if ((await words()) === first) problem("there's nothing behind the framed lie");
    await shot("pass-another");
  }
  console.log("Pass the Lie:", (await words()).match(/THE CROWN GOES TO.*?(\d+ POINTS?|STOLEN WITH ONE LAST LIE)/)?.[1]);
}

/**
 * A Face-Off: two hands on the phone, one at each end. Either one slaps first, right or wrong, sometimes
 * both at the very same moment, once too soon and once not at all, until somebody has five lights.
 */
async function faceoff() {
  await tap(/^Play together/);
  await until((t) => /One phone is enough/.test(t));
  await wait(900);
  await tap(/^Face-Off/);
  await until((t) => /READY\?/.test(t));
  await wait(1200);
  await shot("faceoff-ready");
  const at = async (label) => {
    const b = await page.getByLabel(label).last().boundingBox({ timeout: 3000 });
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const hands = async (...spots) => {
    await fingers.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: spots.map((s, i) => ({ ...s, id: i + 1 })) });
    await fingers.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await hands(await at("Ready, near side"), await at("Ready, far side"));
  let last = null;
  for (let n = 0; n < 14; n++) {
    const now = await until((t) => (/DONE/.test(t) ? "over" : claims.find((s) => s.id !== last && t.includes(s.say))), 12000);
    if (!now) throw new Error("the next one never came");
    if (now === "over") break;
    last = now.id;
    const slap = (side, right) => at(`${right === now.troo ? "Troo" : "Lie"}, ${side} side`);
    const [mine, theirs] = Math.random() < 0.5 ? ["near", "far"] : ["far", "near"];
    if (n === 1) {
      await hands(await slap(mine, true));
      await wait(250);
      await shot("faceoff-too-soon");
    }
    await wait(800 + 25 * now.say.length + (n === 1 ? 1200 : 0));
    await shot("faceoff-up");
    if (n === 2) await until((t) => /ANYBODY|NO TAKERS|CHICKENS/.test(t), 16000);
    else if (n % 3) await hands(await slap(mine, Math.random() < share));
    else await hands(await slap(mine, Math.random() < share), await slap(theirs, true));
    await wait(1100);
    await shot(n === 2 ? "faceoff-nobody" : "faceoff-told");
    await hands({ x: width / 2, y: height * 0.86 }, { x: width / 2, y: height * 0.14 });
    await wait(500);
  }
  if (!(await until((t) => /YOU WIN/.test(t) && /DONE/.test(t)))) throw new Error("nobody won");
  await wait(1500);
  await shot("faceoff-over");
  const [, theirs, mine] = (await page.evaluate(() => [...document.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")).join(" "))).match(/Far side: (\d) of.*Near side: (\d) of/) ?? [];
  console.log(`a Face-Off: ${mine} to ${theirs}`);
  await hands(await at(/^Done, near side/));
  if (!(await until((t) => /FLY HOME/.test(t)))) throw new Error("its stories never came");
  await wait(1500);
  await shot("faceoff-stories");
}

/** What else the title screen opens: My Sky, with a constellation that comes alive, a star, and the list; and Oo's looks, one of them put on. */
/** A Rush: ten answers, some swiped and some tapped, and then the time runs out; the one it ran out on, how it went, and off again at the first tap. */
async function rush() {
  await tap(/^Rush/);
  if (await until((t) => /misses and it/.test(t), 2500)) {
    await wait(900);
    await shot("rush-rules");
    await tap("GO");
  }
  let answered = 0;
  let popped = 0; // How many of them were a statement from a Pop the Lie.
  let past = false; // Whether it said, with the clock still running, that the best so far was passed.
  for (let i = 0; i < 900; i++) {
    const t = await words();
    past ||= /NEW BEST/.test(t);
    if (/RUSH AGAIN/.test(t)) break;
    if (/Tap to see how you did/.test(t)) {
      await wait(900);
      await shot("rush-last");
      await page.touchscreen.tap(width / 2, height * 0.5);
      await wait(400);
      continue;
    }
    const card = cards.find((s) => t.includes(s.say));
    const at = card ? { kind: "claim", story: card } : onScreen(t);
    if (at?.kind !== "claim" || answered >= 10) {
      await wait(120);
      continue;
    }
    await wait(480);
    await shot("rush");
    const says = chance(0.93) ? at.story.troo : !at.story.troo;
    popped += card ? 1 : 0;
    if (answered++ % 2) await tap(says ? "Troo" : "Lie");
    else await dragBy(says ? 150 : -150);
    await wait(250);
    await shot("rush-told");
  }
  if (!(await until((t) => /RUSH AGAIN/.test(t)))) throw new Error("it never said how it went");
  await wait(1800);
  await shot("rush-end");
  // (Without a `--day` it's their first: there's no best to pass yet.)
  if (past !== (Boolean(day) && /Your best yet/.test(await words()))) problem(`a Rush ${past ? "said" : "never said"} "NEW BEST!" on the way`);
  await tap("RUSH AGAIN");
  if (!(await until((t) => !/RUSH AGAIN/.test(t), 2500))) problem("the first tap after a Rush did nothing");
  await wait(2400);
  await tap("Leave Rush");
  await until((t) => /FREE FLIGHT/.test(t));
  await wait(1200);
  console.log(`a Rush: ${answered} answers${popped ? `, ${popped} of them from a Pop the Lie` : ""}${past ? ", past the best so far" : ""}`);
}

async function around() {
  await tap(/^My Sky/);
  if (!(await until((t) => /MY SKY/.test(t) && /uncovered/.test(t)))) throw new Error("My Sky never came");
  for (let i = 0; i < 6; i++) {
    await wait(650);
    await shot(`sky-${i}`);
  }
  // The two constellations whose names are nearest the middle, by name; then a star of the one in front.
  const inFront = async () => {
    const names = page.getByText(/^(AI|PICTURES|SPACE|NATURE|SCIENCE|TECH|MONEY|FOOD|HISTORY|POP CULTURE)$/);
    const at = [];
    for (let i = 0; i < (await names.count()); i++) {
      const b = await names.nth(i).boundingBox();
      if (b) at.push({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
    }
    return at.sort((a, b) => Math.abs(a.x - width / 2) - Math.abs(b.x - width / 2));
  };
  for (const [i, { x, y }] of (await inFront()).slice(0, 2).entries()) {
    await page.touchscreen.tap(x, y);
    if (!(await until((t) => /FLY THERE/.test(t), 2500))) continue;
    await wait(1300);
    await shot(`sky-name-${i}`);
    await tap("Close this");
    await wait(500);
  }
  const front = (await inFront())[0];
  if (front) await page.touchscreen.tap(front.x, front.y - 80);
  await wait(1300);
  await shot("sky-star");
  await tap("Close this story").catch(() => {});
  await wait(500);
  await press("SEE THE LIST");
  await wait(900);
  await shot("sky-list");
  await tap(/^Space: \d+ of \d+ uncovered/).catch(() => {});
  await wait(900);
  await shot("sky-list-open");
  await press("BACK TO THE GLOBE");
  await wait(900);
  await tap("Back to the start");
  await until((t) => /FREE FLIGHT/.test(t));
  await wait(1200);
  await tap(/^Oo's looks/);
  await wait(1500);
  await shot("looks");
  const mine = page.getByLabel(/^(?!.*not earned)(?=.*(paper|glasses|eye|nose|patch|beanie|mustache|lashes|hat|cap|crown|helmet)).*$/i);
  if (await mine.count()) {
    await mine.first().tap({ force: true });
    await wait(900);
    await shot("looks-on");
  }
  await tap("Back to the start");
  await until((t) => /FREE FLIGHT/.test(t));
}

/** A week that's over: which of the three was it, and then the rest of it, down to the buttons. */
async function week() {
  await tap(/^Your week is in/);
  if (!(await until((t) => /ONE OF THESE WAS YOU/.test(t), 12000))) throw new Error("it never asked which one you were");
  await wait(1200);
  await shot("week-asks");
  const three = (await page.getByRole("button").evaluateAll((all) => all.map((x) => x.getAttribute("aria-label")).filter(Boolean))).filter((x) => !/^(Back to the start|Play Troolies|Look ahead|Poke)/.test(x));
  if (three.length !== 3) problem("three to pick from, not these:", three.join(", "));
  const mine = three[Math.floor(Math.random() * three.length)];
  await tap(mine);
  await wait(700);
  await shot("week-shoots");
  if (!(await until((t) => /FLY HOME/.test(t), 12000))) throw new Error(`nothing came of picking ${mine}`);
  await wait(1500);
  await shot("week");
  console.log(`last week: ${three.join(", ")}; picked ${mine}`);
  await tap("FLY HOME");
  await until((t) => /FREE FLIGHT/.test(t));
  await wait(1200);
  if (await page.getByLabel(/^Your week is in/).count()) problem("the week that was told is still waiting");
}

/** Two things drift by on the title screen, each from its own side: they're popped, and a story is opened by a tap on what it says. (None with Reduce Motion.) */
async function strays() {
  const it = page.getByTestId("stray");
  if (process.argv.includes("--still")) {
    await wait(5000);
    if (await it.count()) problem("something drifts by, with Reduce Motion on");
    return;
  }
  for (let n = 1; n <= 2; n++) {
    let box = null;
    for (let i = 0; i < 300 && !box; i++) {
      await wait(150);
      box = (await it.count()) ? await it.first().boundingBox() : null;
      // (Not while it's behind the planet, or only just coming in.)
      const mid = box ? box.x + box.width / 2 : 0;
      if (box && (mid < 24 || mid > width - 24 || Math.abs(mid - width / 2) < width * 0.31)) box = null;
    }
    if (!box) return problem("nothing drifted by");
    await shot(`stray-${n}`);
    await it.first().tap({ force: true });
    await wait(260);
    await shot(`stray-${n}-popped`);
    if (await it.count()) problem("what drifted by didn't pop");
    await wait(900);
    await shot(`stray-${n}-says`);
  }
  const story = page.getByRole("button", { name: / See the story$/ });
  if (!(await story.count())) return;
  await story.first().tap({ force: true });
  if (!(await until((t) => /MY SKY/.test(t)))) return problem("what it said led nowhere");
  await wait(1500);
  await shot("stray-story");
  if (!(await page.getByLabel("Close this story").count())) problem("My Sky didn't open on its story");
  await tap(/^Back to the start$/);
  await until((t) => /FREE FLIGHT/.test(t));
  await wait(1200);
}

await page.goto(String(pathToFileURL(join(folder, "index.html"))) + room);
await wait(1000);
await shot("settings");
await tap(/^Play Troolies/);
await until((t) => /FREE FLIGHT/.test(t));
await wait(1200);
await shot("home");
if (weekEnds)
  await week().catch(async (e) => {
    problem("stuck at the week's end:", String(e).slice(0, 200));
    await shot("stuck");
  });
if (process.argv.includes("--stray")) await strays();
for (let flight = 1; flight <= Number(option("flights", "1")); flight++) {
  if (flight === 1) await tap("FLY");
  else {
    // From a landing, home first: more flights start there.
    await tap(/^(FLY HOME|Back to the start)$/);
    await until((t) => /FREE FLIGHT/.test(t));
    await wait(1200);
    await shot("home-flown");
    await tap(/^Free Flight/i);
    // Where to? To a subject one time (or to get even), anywhere the next.
    if (!(await until((t) => /WHERE TO\?/.test(t)))) problem("it never asked where to");
    await wait(1200);
    await shot("where");
    await tap(flight % 2 ? "ANYWHERE" : payback && flight === 2 ? /^Payback: / : /^Space: /);
  }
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
      // (The first one is flicked away, with a thumb that lingers; a card with more under its fade scrolls in place of that.)
      if (flown.length === 1 && at.kind === "claim") await flickUp(700);
      if (flown.length !== 1 || (await until((t) => (DONE.test(t) ? null : true), 1500)) === null) await tap(/^(FLY ON|LAND|LAND IT|FLY TO THE BIG ONE)$/);
    } catch (e) {
      problem(`stuck at a ${at.kind}:`, String(e).slice(0, 200));
      await shot("stuck");
      break;
    }
    await wait(1000);
  }
  await wait(2500);
  await shot("landed");
  // (The game's own lettering has its zeros drawn as an O.)
  const [, score = "?", hit = "?", of = "?"] = (await words()).match(/([\dO,]+) (\d) of (\d) right/) ?? [];
  console.log(`flight ${flight}: ${flown.join(", ")}: ${score.replace(/O/g, "0")} points, ${hit} of ${of} right`);
}
const people = Number(option("table", "0"));
for (const [on, what, go] of [
  [people, "the table", () => table(people)],
  [process.argv.includes("--pass"), "Pass the Lie", passTheLie],
  [process.argv.includes("--faceoff"), "the Face-Off", faceoff],
  [process.argv.includes("--rush"), "Rush", rush],
  [process.argv.includes("--around"), "My Sky or Oo's looks", around],
]) {
  if (!on) continue;
  // (After a Rush it's there already.)
  await tap(/^(FLY HOME|Back to the start)$/).catch(() => {});
  await until((t) => /FREE FLIGHT/.test(t));
  await wait(1200);
  await go().catch(async (e) => {
    problem(`stuck at ${what}:`, String(e).slice(0, 200));
    await shot("stuck");
  });
}
await browser.close();
console.log(problems ? `${problems} problem(s). Pictures: ${shots}` : `No problems. Pictures: ${shots}`);
process.exit(problems ? 1 : 0);
