/**
 * What an iPhone would make of the game's styles, checked in the browser preview (`--debug`).
 *
 * A browser draws and animates nearly anything, so a mistake that would leave a gradient out, or a
 * view sitting still, on an iPhone looks fine there. So every style the game uses goes through React
 * Native's own code for iOS (the installed version's: its list of styles, and what it makes of
 * colors, gradients, shadows and transforms), every animated one is held to what the iPhone's
 * animation thread can run, and glowing text has to have room for its glow (iOS draws text only
 * inside its own box). Each thing found is reported once in the console, where robot.mjs counts it as
 * a problem. And `?text=1.25` after the page's address grows its text as the iPhone's own text size
 * would, each as far as it lets itself be grown.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

/** Added to the preview's "react-native": the same parts, each looking at its style first. */
export const IPHONE_RULES = `
  import { createContext, createElement, useContext } from "react";
  import { Animated as WebAnimated, Pressable as WebPressable, ScrollView as WebScrollView, StyleSheet as Sheet, Text as WebText, View as WebView, useWindowDimensions as webDimensions } from "react-native-web-itself";
  import KNOWN from "react-native-for-ios/Libraries/Components/View/ReactNativeStyleAttributes";
  const ANIMATES = new Set(["opacity", "transform", "zIndex", "borderRadius", "backgroundColor", "borderColor"]);
  const MOVES = new Set(["translateX", "translateY", "scale", "scaleX", "scaleY", "rotate", "rotateZ", "skewX", "skewY"]);
  // Sizes and places: a number, or a share of the parent. "12px" is only a browser's.
  const LENGTHS = /^(width|height|(min|max)(Width|Height)|top|left|right|bottom|(margin|padding)(Top|Left|Right|Bottom|Horizontal|Vertical)?|gap|rowGap|columnGap|flexBasis|fontSize|lineHeight|letterSpacing|border(Top|Left|Right|Bottom)?Width|border(Top|Bottom)?(Left|Right)?Radius)$/;
  const told = new Set();
  const tell = (what) => { if (!told.has(what)) { told.add(what); console.error("Not on an iPhone: " + what); } };
  const short = (v) => { const s = typeof v === "string" ? v : JSON.stringify(v); return s.length > 160 ? s.slice(0, 160) + "…" : s; };
  const moves = (v) => Boolean(v) && typeof v === "object" && typeof v.__getValue === "function";
  /** How many things a comma-separated style lists, not counting commas inside brackets. */
  const count = (s) => { let deep = 0, n = 1; for (const c of s) { if (c === "(") deep++; else if (c === ")") deep--; else if (c === "," && !deep) n++; } return n; };
  /** An animated value's own curve, and those of the values it's made from. */
  const curve = (v, where) => {
    const c = v?._config;
    if (c?.inputRange) {
      if (c.easing) tell(where + " animated along an easing of the interpolation's own");
      if (c.inputRange.length !== c.outputRange.length) tell(where + " animated from " + c.inputRange.length + " points to " + c.outputRange.length);
      if (c.inputRange.some((x, i) => i && x < c.inputRange[i - 1])) tell(where + " animated over an input that doesn't rise: " + c.inputRange.join(", "));
      if (c.inputRange.some((x) => !Number.isFinite(x))) tell(where + " animated over " + c.inputRange.join(", "));
      if (c.outputRange.some((x) => (typeof x === "number" ? !Number.isFinite(x) : !/^-?[\\d.]+(deg|rad)$|^#|^rgb/.test(x)))) tell(where + " animated to " + c.outputRange.join(", "));
    }
    for (const part of [v?._parent, v?._a, v?._b]) if (moves(part)) curve(part, where);
  };
  const look = (style, animated, text) => {
    const flat = Sheet.flatten(style) ?? {};
    for (const [key, v] of Object.entries(flat)) {
      if (v === undefined || v === null) continue;
      const known = KNOWN[key];
      if (!known) { tell("the style " + key); continue; }
      if (key === "transform") {
        if (!Array.isArray(v)) { tell("a transform that isn't a list: " + short(v)); continue; }
        for (const step of v) for (const [move, to] of Object.entries(step)) {
          if (/perspective|rotate[XY]|matrix/.test(move)) tell(move + ", which stops nearby text being drawn on iOS");
          if (moves(to)) { if (!animated || !MOVES.has(move)) tell(move + " animated"); curve(to, move); }
          else if (typeof to === "number" ? !Number.isFinite(to) : !/^-?[\\d.]+(deg|rad|%)$/.test(to)) tell(move + " by " + to);
        }
        continue;
      }
      if (moves(v)) { if (!animated || !ANIMATES.has(key)) tell(key + " animated"); curve(v, key); continue; }
      if (typeof v === "number" && !Number.isFinite(v)) tell(key + " of " + v);
      if (LENGTHS.test(key) && typeof v === "string" && !/^(-?[\\d.]+%|auto)$/.test(v)) tell(key + " of " + v);
      if (typeof known === "object" && known.process) {
        let made;
        try { made = known.process(v); } catch (e) { tell(key + " of " + short(v) + ": " + e.message); continue; }
        if (made === null || made === undefined) tell(key + " of " + short(v));
        else if (Array.isArray(made) && typeof v === "string" && /^(boxShadow|backgroundImage)$/.test(key) && v !== "none" && made.length !== count(v)) tell(key + " of " + short(v));
      }
    }
    // Text's glow or shadow is cut off at the edge of the text's own box, padding included.
    if (text && flat.textShadowColor && flat.textShadowRadius) {
      const room = Math.min(...["Top", "Bottom", "Left", "Right"].map((side) => flat["padding" + side] ?? flat[/Top|Bottom/.test(side) ? "paddingVertical" : "paddingHorizontal"] ?? flat.padding ?? 0));
      if (room < flat.textShadowRadius * 0.6) tell("a glow of " + flat.textShadowRadius + " around text with " + room + " of room for it (" + short(flat.fontSize ?? "its own") + " points)");
    }
  };
  const watched = (Of, animated, text) => (props) => { look(typeof props.style === "function" ? props.style({ pressed: false }) : props.style, animated, text); if (props.contentContainerStyle) look(props.contentContainerStyle, animated); return createElement(Of, props); };
  const GROWN = Number(new URLSearchParams(location.search).get("text")) || 1;
  export const useWindowDimensions = () => ({ ...webDimensions(), fontScale: GROWN });
  const Around = createContext(null);
  /** Text as big as the person's text size has it. Text inside other text grows with it, unless it says otherwise. */
  const GrownText = (props) => {
    const around = useContext(Around);
    const { allowFontScaling, maxFontSizeMultiplier: most, style } = props;
    if (GROWN === 1) return createElement(WebText, props);
    const own = allowFontScaling === false ? 1 : most > 0 ? Math.min(GROWN, most) : GROWN;
    const by = around !== null && allowFontScaling === undefined && most === undefined ? around : own;
    const flat = { ...Sheet.flatten(style) };
    if (typeof flat.fontSize === "number" || around === null) flat.fontSize = (flat.fontSize ?? 14) * by;
    for (const key of ["lineHeight", "letterSpacing"]) if (typeof flat[key] === "number") flat[key] *= by;
    return createElement(Around.Provider, { value: by }, createElement(WebText, { ...props, style: flat }));
  };
  export const View = watched(WebView), Text = watched(GrownText, false, true), Pressable = watched(WebPressable), ScrollView = watched(WebScrollView);
  export const Animated = { ...WebAnimated, View: watched(WebAnimated.View, true), Text: watched(WebAnimated.Text, true, true) };`;

/** Lets the preview use React Native's own files: their types taken out, and told they're on iOS. */
export function reactNativeForIos(app) {
  const need = createRequire(join(app, "package.json"));
  const babel = need("@babel/core");
  const inside = join(app, "node_modules/react-native/");
  const stand = (contents) => ({ contents, loader: "js" });
  return {
    name: "react-native-for-ios",
    setup(build) {
      build.onResolve({ filter: /^react-native-for-ios\// }, (a) => ({ path: join(inside, a.path.replace("react-native-for-ios/", "") + ".js") }));
      build.onResolve({ filter: /\/(Platform|ReactNativeFeatureFlags)$/ }, (a) => (a.importer.startsWith(inside) ? { path: a.path.split("/").at(-1), namespace: "ios" } : undefined));
      build.onLoad({ filter: /^Platform$/, namespace: "ios" }, () => stand(`export default { OS: "ios", isTV: false, select: (o) => o.ios ?? o.native ?? o.default };`));
      // Its switches, each at the setting it ships with.
      const switches = readFileSync(join(inside, "src/private/featureflags/ReactNativeFeatureFlags.js"), "utf8").matchAll(/^export const (\w+): Getter<[^>]+> = \w+\('\w+', (.+)\);$/gm);
      const flags = [...switches].map(([, name, set]) => `export const ${name} = () => ${set};`).join("\n");
      build.onLoad({ filter: /^ReactNativeFeatureFlags$/, namespace: "ios" }, () => stand(flags));
      build.onLoad({ filter: /\/react-native\/(Libraries|src)\/.*\.js$/ }, (a) => ({
        contents: babel.transformSync(readFileSync(a.path, "utf8"), {
          babelrc: false,
          configFile: false,
          filename: a.path,
          plugins: [need("babel-plugin-syntax-hermes-parser"), [need("@babel/plugin-transform-flow-strip-types"), { all: true }]],
        }).code,
        loader: "jsx",
      }));
    },
  };
}
