/**
 * Builds Troolies (docs/troolies.md) as a web page anyone can play in a browser: the app's own game,
 * stories and sounds, opened from its card at the bottom of Settings.
 *
 *   node scripts/troolies/preview.mjs <folder> [--debug]
 *
 * It writes index.html and app.js there. `--debug` keeps the code readable, and reports in the
 * console whatever an iPhone would draw differently (iphone.mjs, beside this). The iPhone's own parts
 * (haptics, the sound player, the Keychain) have small stand-ins below; everything else is the app's
 * code. It takes a second or two, so it's also the quickest way to look at a change: robot.mjs,
 * beside this, flies whole flights in it.
 */
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { IPHONE_RULES, reactNativeForIos } from "./iphone.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const app = join(root, "mobile");
// (Comes with the server's own tools: npm install in the main folder, and in mobile.)
const esbuild = createRequire(join(root, "package.json"))("esbuild");

const out = process.argv[2];
if (!out) {
  console.error("Say where to put it: node scripts/troolies/preview.mjs <folder>");
  process.exit(1);
}
const debug = process.argv.includes("--debug");

/** Packages that need the iPhone, or the app around the game, by what they do in a browser. */
const PACKAGES = {
  "expo": `export const requireOptionalNativeModule = () => null;`,
  "expo-haptics": `
    export const ImpactFeedbackStyle = { Light: "light", Medium: "medium", Heavy: "heavy" };
    export const NotificationFeedbackType = { Success: "success", Warning: "warning", Error: "error" };
    export const impactAsync = async () => {}, selectionAsync = async () => {}, notificationAsync = async () => {};`,
  // The app's player, on the browser's own audio, whose levels an iPhone's browser respects. It wakes with the first touch: browsers play nothing before that.
  "expo-audio": `
    let ctx = null;
    const wake = () => { try { ctx ??= new (window.AudioContext ?? window.webkitAudioContext)(); if (ctx.state !== "running") void ctx.resume(); } catch {} };
    for (const e of ["pointerdown", "touchend", "keydown"]) window.addEventListener(e, wake, true);
    const read = (url) => Uint8Array.from(atob(url.slice(url.indexOf(",") + 1)), (c) => c.charCodeAt(0)).buffer;
    export const createAudioPlayer = (src) => {
      let sound = null, node = null;
      const stop = () => { try { node?.stop(); } catch {} node = null; };
      return {
        volume: 1, loop: false,
        play() {
          if (typeof src !== "string" || !ctx) return;
          const start = () => { if (!sound || ctx.state !== "running") return; stop(); node = ctx.createBufferSource(); const gain = ctx.createGain(); gain.gain.value = this.volume; node.buffer = sound; node.loop = this.loop; node.connect(gain).connect(ctx.destination); node.start(); };
          if (sound) start(); else ctx.decodeAudioData(read(src)).then((s) => { sound = s; start(); }).catch(() => {});
        },
        pause: stop, seekTo: async () => stop(), remove: stop,
      };
    };
    export const setAudioModeAsync = async () => {};
    export const setIsAudioActiveAsync = async () => {};`,
  "expo-web-browser": `export const openBrowserAsync = async (href) => { const a = Object.assign(document.createElement("a"), { href, target: "_blank", rel: "noopener" }); document.body.append(a); a.click(); a.remove(); };`,
  "expo-font": `
    import { useEffect, useState } from "react";
    const loaded = new Set();
    export function useFonts(fonts) {
      const [ok, setOk] = useState(() => Object.keys(fonts).every((name) => loaded.has(name)));
      useEffect(() => { if (!ok) void Promise.all(Object.entries(fonts).map(async ([name, file]) => { document.fonts.add(await new FontFace(name, "url(" + file + ")").load()); loaded.add(name); })).then(() => setOk(true), () => {}); }, []);
      return [ok, null];
    }`,
  "@expo-google-fonts/orbitron/700Bold": `import file from "${join(app, "node_modules/@expo-google-fonts/orbitron/700Bold/Orbitron_700Bold.ttf")}"; export const Orbitron_700Bold = file;`,
  "expo-status-bar": `export const StatusBar = () => null;`,
  "expo-router": `export const usePathname = () => "/history";`,
  // An iPhone's own room at its top and bottom, for looking at the game as it will be there: index.html?top=59&bottom=34
  "react-native-safe-area-context": `
    const asked = new URLSearchParams(location.search);
    const room = (side) => (asked.has(side) ? Number(asked.get(side)) || 0 : 8);
    const insets = { top: room("top"), bottom: room("bottom"), left: 0, right: 0 };
    export const useSafeAreaInsets = () => insets;`,
  // Kept in the browser where it can be, else only while the page is open. (Not while you're looking ahead: peek.js.)
  "@react-native-async-storage/async-storage": `
    const here = new Map();
    const keep = (f) => { if (window.troolies.peeking) return undefined; try { return f(window.localStorage); } catch { return undefined; } };
    export default {
      getItem: async (k) => keep((s) => s.getItem(k)) ?? here.get(k) ?? null,
      setItem: async (k, v) => { here.set(k, v); keep((s) => s.setItem(k, v)); },
      removeItem: async (k) => { here.delete(k); keep((s) => s.removeItem(k)); },
    };`,
  // Always night here, as in the game. Sharing copies the words instead: a page inside another can't open the Share sheet.
  "react-native": `
    export * from "react-native-web-itself";
    export const useColorScheme = () => "dark";
    export const Share = {
      sharedAction: "sharedAction",
      dismissedAction: "dismissedAction",
      share: async ({ message }) => { const copied = await copy(message); window.dispatchEvent(new CustomEvent("troolies-shared", { detail: { message, copied } })); return { action: "sharedAction" }; },
    };
    // Where the page may not use the clipboard, the old way; and if that's refused too, the page shows the words.
    async function copy(words) {
      try { await navigator.clipboard.writeText(words); return true; } catch {}
      const box = Object.assign(document.createElement("textarea"), { value: words });
      box.style.cssText = "position:fixed;top:0;left:0;opacity:0"; document.body.append(box); box.select();
      try { return document.execCommand("copy"); } catch { return false; } finally { box.remove(); }
    }`,
};
if (debug) PACKAGES["react-native"] += IPHONE_RULES;
/** The clock, which can be set to another day to look ahead (peek.js): there before anything reads the time. */
const CLOCK = `window.troolies = { peeking: false }; (() => { const Real = Date; let ahead = 0; window.Date = class extends Real { constructor(...at) { super(...(at.length ? at : [Real.now() + ahead])); } static now() { return Real.now() + ahead; } }; window.troolies.clock = (to) => { ahead = to === null ? 0 : to - Real.now(); }; })();`;
/** The app's own files that reach the server or the rest of the app. */
const FILES = {
  // (No server, so no weekly stories and no real pictures; a script may put a pretend one on `window.trooliesServer` in the debug build.)
  [join(app, "src/lib/settings.tsx")]: `const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches; const client = ${debug ? "window.trooliesServer ?? null" : "null"}; export const useSettings = () => ({ reduceMotion: still, client, server: null });`,
  [join(app, "src/components/NewReviewNotice.tsx")]: `export const NewReviewNotice = () => null;`,
};

const standIns = {
  name: "stand-ins",
  setup(build) {
    build.onResolve({ filter: /^react-native-web-itself$/ }, () => ({ path: join(app, "node_modules/react-native-web/dist/index.js") }));
    build.onResolve({ filter: /.*/ }, (a) => (a.path in PACKAGES && a.namespace !== "stand-in" ? { path: a.path, namespace: "stand-in" } : undefined));
    build.onLoad({ filter: /.*/, namespace: "stand-in" }, (a) => ({ contents: PACKAGES[a.path], loader: "js", resolveDir: app }));
    build.onLoad({ filter: /\.tsx$/ }, (a) => (FILES[a.path] ? { contents: FILES[a.path], loader: "js", resolveDir: app } : undefined));
  },
};

mkdirSync(out, { recursive: true });
const { metafile } = await esbuild.build({
  entryPoints: [join(here, "preview.jsx")],
  outfile: join(out, "app.js"),
  bundle: true,
  minify: !debug,
  sourcemap: debug ? "inline" : false,
  nodePaths: [join(app, "node_modules")],
  jsx: "automatic",
  target: "es2020",
  mainFields: ["browser", "module", "main"],
  resolveExtensions: [".web.tsx", ".web.ts", ".web.js", ".tsx", ".ts", ".jsx", ".mjs", ".js", ".json"],
  // The hum and the pulse (.m4a) belong to the app around the game: they're left out.
  loader: { ".js": "jsx", ".ttf": "dataurl", ".wav": "dataurl", ".m4a": "empty" },
  define: { "process.env.NODE_ENV": debug ? '"development"' : '"production"', "process.env.EXPO_OS": '"web"', __DEV__: "false", global: "window" },
  banner: { js: CLOCK },
  plugins: debug ? [reactNativeForIos(app), standIns] : [standIns],
  logLevel: "warning",
  metafile: true,
});
writeFileSync(
  join(out, "index.html"),
  `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Troolies</title>
<meta name="claude:search" content="Troolies, a space arcade game about the true stories behind things people get wrong. Fly through eight stops: flick a claim into the LIE or TROO portal, pop the lie among three statements, spin a dial to the year something happened, and take on one famous myth. Also a 60-second rush, and a night sky that fills with every story learned. Glowing glass screens over stars, with goggle eyes that watch you. A trivia, true-or-false, myth-busting game.">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<style>html,body{height:100%;margin:0;background:#04060d;overflow:hidden;overscroll-behavior:none}#root{position:fixed;inset:0;display:flex;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}</style>
</head>
<body>
<div id="root"></div>
<script src="app.js"></script>
</body>
</html>
`,
);
// (And the stories as they are now, for the robot to know the answers by: the page has its own.)
for (const file of ["deck", "posts"]) cpSync(join(app, `src/lib/troolies/${file}.json`), join(out, `stories/${file}.json`));
console.log(`Troolies is in ${resolve(out)} (${(Object.values(metafile.outputs)[0].bytes / 1024 / 1024).toFixed(1)} MB). Open index.html in a browser.`);
