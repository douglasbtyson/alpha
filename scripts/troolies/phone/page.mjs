/**
 * Stands in for Playwright, so that robot.mjs plays on the stand-in iPhone (phone.mjs) in place of a
 * browser: the few things it asks of a page, answered from React Native's own tree of views. The
 * robot's `--iphone` uses it, with a bundle made by bundle.mjs, and more of the robot's options mean
 * something here:
 *
 *   --draw                          draws each screen, as the native side was given it (draw.mjs; that does need Playwright)
 *   --tell=words,taps,speak,work    says, for each screen: which texts are cut with "…"; which buttons are small or
 *                                   covered; what VoiceOver would read; how much is redrawn, and how much moves
 *   --tell=taken                    says what goes away by itself where a finger may be resting, and how long after the
 *                                   last tap: an iPhone never lets go of a finger that was on it
 *   --without=ExpoAudio,ExpoHaptics as on an iPhone whose build doesn't have those native parts yet
 *   --wider=1.05                    with every letter that much wider: how close to its edges is it?
 *   --hold=250                      with a finger that takes that long to lift after each tap (ms; 60 without it)
 *   --rest=1000                     with a thumb that comes down again after each tap, somewhere on the page, and rests
 *                                   there that long (ms)
 *
 * A line of text that an iPhone would leave out, or a word it would break in two, is always a problem, and so is a
 * finger whose view is taken away before it lifts: an iPhone never lets go of that one (components/troolies/hand.ts).
 */
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { cutWords, hardToTap, spoken } from "./checks.mjs";
import { iphone } from "./phone.mjs";

const option = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? "";
const tell = option("tell").split(",");
const drawn = process.argv.includes("--draw");
const hold = Number(option("hold") || 60);

/** Its letters: the game's own, and for the iPhone's, which can't be had here, ones about as wide. */
const LETTERS = "/usr/share/fonts/truetype/liberation/LiberationSans-";
/** The components a view is in, the nearest first. */
const madeBy = (n, most = 4) => {
  const names = [];
  for (let at = n.handle; at && names.length < most; at = at.return) {
    const name = typeof at.type === "function" ? at.type.displayName || at.type.name : "";
    if (name && !/^(Animated|Pressable|View|Text|ScrollView)/.test(name) && name !== names[names.length - 1]) names.push(name);
  }
  return names.join(" in ");
};
const app = resolve(dirname(fileURLToPath(import.meta.url)), "../../../mobile");
const fonts = { regular: `${LETTERS}Regular.ttf`, bold: `${LETTERS}Bold.ttf`, Orbitron_700Bold: join(app, "node_modules/@expo-google-fonts/orbitron/700Bold/Orbitron_700Bold.ttf") };
const flat = (s) => s.replace(/\u2060/g, "").replace(/\s+/g, " ").trim();
const fits = (want, exact) => (s) => {
  if (s === null || s === undefined) return false;
  const t = flat(String(s));
  if (want instanceof RegExp || typeof want === "object") return want.test(t);
  return exact ? t === flat(want) : t.toLowerCase().includes(flat(want).toLowerCase());
};
let phone = null;

const pageOf = (options, scripts) => {
  const on = { console: [], pageerror: [] };
  const say = (level, text) => {
    if (level === "log" || level === "asked for" || level === "command" || level === "alert") return;
    if (/devtools websocket|Require cycle/.test(text)) return;
    if (level === "fatal" || level === "rejection") for (const f of on.pageerror) f(new Error(text));
    else for (const f of on.console) f({ type: () => (level === "warn" ? "warning" : "error"), text: () => `[${level}] ${text}` });
  };
  const nameOf = (n) => n.props.accessibilityLabel ?? phone.textOf(n);
  const locator = (find, pick = (all) => all[0]) => {
    const get = async (timeout = 3000) => {
      for (let t = 0; ; t += 50) {
        const n = pick(find());
        if (n) return n;
        if (t >= timeout) return null;
        await phone.wait(50);
      }
    };
    const must = async (timeout) => {
      const n = await get(timeout);
      if (!n) throw new Error(`Timeout ${timeout}ms: nothing like it on the screen`);
      return n;
    };
    return {
      last: () => locator(find, (all) => all.at(-1)),
      first: () => locator(find, (all) => all[0]),
      nth: (i) => locator(find, (all) => all.at(i)),
      count: async () => find().length,
      boundingBox: async ({ timeout = 3000 } = {}) => {
        const n = await get(timeout);
        return n ? phone.boxOf(n) : null;
      },
      tap: async ({ timeout = 3000 } = {}) => {
        const n = await must(timeout);
        const b = phone.boxOf(n);
        const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
        phone.finger.down([{ x, y }]);
        await phone.wait(hold);
        phone.finger.up();
        await phone.wait(20);
      },
      fill: async (words) => {
        const n = await must(3000);
        if (phone.focused?.tag !== n.tag) {
          const b = phone.boxOf(n);
          // (On an iPhone a field that's touched takes the keyboard by itself.)
          phone.finger.down([{ x: b.x + b.width / 2, y: b.y + b.height / 2 }]);
          await phone.wait(40);
          phone.finger.up();
          await phone.wait(20);
        }
        if (phone.focused?.tag !== n.tag) {
          phone.world.nativeFabricUIManager.dispatchCommand(n, "focus", []);
          await phone.wait(300);
        }
        phone.type(words);
        await phone.wait(30);
      },
      press: async (key) => {
        await must(3000);
        if (key === "Enter") phone.submit();
        await phone.wait(30);
      },
      evaluateAll: async (f) => f(find().map((n) => ({ getAttribute: (k) => (k === "aria-label" ? (n.props.accessibilityLabel ?? null) : null), textContent: phone.textOf(n) }))),
    };
  };
  const page = {
    on: (kind, f) => on[kind]?.push(f),
    goto: async (url) => {
      const q = new URL(url).searchParams;
      // What the page's own script would have put in a browser's storage, and the day it is.
      const kept = {};
      let ahead = 0;
      for (const [f, args] of scripts) {
        const box = vm.createContext({ localStorage: { setItem: (k, v) => (kept[k] = v) }, args });
        vm.runInContext(`(${f})(args)`, box);
        ahead = vm.runInContext("Date.now()", box) - Date.now();
      }
      phone = await iphone({
        bundle: fileURLToPath(new URL("iphone.js", url)),
        size: `${options.viewport.width}x${options.viewport.height}`,
        insets: { top: Number(q.get("top") ?? 59), bottom: Number(q.get("bottom") ?? 34) },
        text: Number(q.get("text") ?? 1),
        still: options.reducedMotion === "reduce",
        now: Date.now() + ahead,
        store: kept,
        fonts,
        wider: Number(option("wider") || 1),
        log: say,
        missing: option("without").split(",").filter(Boolean),
      });
      phone.thumb = Number(option("rest") || 0);
      if (tell.includes("taken")) {
        // (By the time something is taken away, it no longer knows what it was in.)
        const made = new Map();
        phone.onMake = (n) => made.set(n.tag, madeBy(n));
        phone.onTaken = (gone, after) => {
          const by = new Map();
          for (const g of gone) by.set(g.by.tag, [...(by.get(g.by.tag) ?? []), g]);
          for (const all of by.values()) {
            const { by: n, n: under } = all[0];
            const b = phone.boxOf(n);
            const words = (n.props.accessibilityLabel ?? phone.textOf(n)).replace(/\s+/g, " ").slice(0, 40);
            console.log(`TAKEN ${made.get(under.tag)}${words ? ` “${words}”` : ""} (${b.width.toFixed(0)}×${b.height.toFixed(0)}, ${all.length} points) ${after.toFixed(0)} ms after the last tap`);
          }
        };
      }
      await phone.start();
      await phone.wait(500);
    },
    waitForTimeout: (ms) => phone.wait(ms),
    touchscreen: {
      tap: async (x, y) => {
        phone.finger.down([{ x, y }]);
        await phone.wait(hold);
        phone.finger.up();
        await phone.wait(20);
      },
    },
    screenshot: async ({ path }) => {
      const name = path.split("/").pop().replace(/^\d+-|\.png$/g, "");
      for (const { lost, what } of cutWords(phone)) {
        if (lost) say("error", `${name}: ${what}`);
        else if (tell.includes("words")) console.log(`WORDS ${name}: ${what}`);
      }
      if (tell.includes("taps")) for (const what of hardToTap(phone)) console.log(`TAPS ${name}: ${what}`);
      if (tell.includes("speak")) for (const e of spoken(phone)) console.log(`SPEAK ${name}: ${e.role ? `[${e.role}] ` : ""}${e.words}${e.hint ? ` (${e.hint})` : ""}${e.state && Object.values(e.state).some(Boolean) ? ` ${JSON.stringify(e.state)}` : ""}`);
      if (tell.includes("work")) {
        // (No longer than this, or the robot would miss what comes next.)
        const before = phone.commits;
        await phone.wait(500);
        console.log(`WORK ${name}: redrawn ${phone.commits - before} times in half a second, ${phone.all().length} views, ${phone.running.size} moving`);
      }
      if (drawn) await (await import("./draw.mjs")).draw(phone, path);
    },
    getByLabel: (want, { exact = false } = {}) => locator(() => phone.all().filter((n) => fits(want, exact)(n.props.accessibilityLabel))),
    getByText: (want, { exact = false } = {}) => locator(() => phone.all().filter((n) => phone.isText(n) && fits(want, exact)(phone.textOf(n)))),
    getByRole: (role, { name, exact = false, disabled } = {}) =>
      locator(() => phone.all().filter((n) => (n.props.accessibilityRole ?? n.props.role) === role && (name === undefined || fits(name, exact)(nameOf(n))) && (disabled === undefined || Boolean(n.props.accessibilityState?.disabled) === disabled))),
    getByTestId: (want) => locator(() => phone.all().filter((n) => n.props.testID === want)),
    getByPlaceholder: (want) => locator(() => phone.all().filter((n) => fits(want, false)(n.props.placeholder))),
    evaluate: async (f) => {
      if (String(f).includes("createTreeWalker")) return phone.all().filter((n) => phone.isText(n) && phone.textOf(n).trim() && phone.seen(n) >= 0.4).map((n) => phone.textOf(n)).join(" ").replace(/\u2060/g, "").replace(/\s+/g, " ");
      if (String(f).includes("aria-label")) return phone.all().map((n) => n.props.accessibilityLabel).filter(Boolean).join(" ");
      throw new Error("the stand-in can't do that");
    },
  };
  return page;
};

export const chromium = {
  launch: async () => ({
    newContext: async (options) => {
      const scripts = [];
      return {
        addInitScript: async (f, args) => void scripts.push([String(f), args]),
        newPage: async () => pageOf(options, scripts),
        newCDPSession: async () => ({
          send: async (_what, { type, touchPoints }) => {
            if (type === "touchStart") phone.finger.down(touchPoints.map((p, i) => ({ id: i + 1, ...p })));
            else if (type === "touchMove") phone.finger.move(touchPoints.map((p, i) => ({ id: i + 1, ...p })));
            else phone.finger.up();
            await phone.wait(1);
          },
        }),
      };
    },
    close: async () => {},
  }),
};


