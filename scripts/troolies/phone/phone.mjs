/**
 * A stand-in iPhone: runs an app's real iPhone bundle (React Native's own renderer, animations and touch
 * handling, as an iPhone gets them) in Node, with a native side made here: layout by Yoga, the engine
 * React Native lays out with; the native driver's animations; UIKit's rules for what a finger hits;
 * and time that runs as fast as the computer can.
 */
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const Yoga = (await import("yoga-layout")).default;
const fontkit = require("fontkit");

/** `bundle`: the file Metro made. `size`: "393x852". `insets`: {top, bottom}. `text`: the iPhone's own text size. `still`: Reduce Motion. `store`: what AsyncStorage holds already. */
export async function iphone({ bundle, size = "393x852", insets, text = 1, wider = 1, still = false, now = Date.now(), store = {}, fonts, voiceOver = false, missing = [], log = () => {}, seed = 1 }) {
  const [width, height] = size.split("x").map(Number);
  const room = { top: height < 700 ? 20 : 59, bottom: height < 700 ? 0 : 34, left: 0, right: 0, ...insets };
  const said = []; // (Everything React Native complained of: {level, text}.)
  const complain = (level, words) => {
    said.push({ level, text: String(words) });
    log(level, String(words));
  };

  // ---- Time ----
  let clock = 0; // ms since the app started
  const started = now;
  const tasks = []; // {at, order, run}
  let order = 0;
  const later = (run, ms = 0) => {
    const t = { at: clock + Math.max(0, Number(ms) || 0), order: order++, run };
    tasks.push(t);
    return t;
  };
  const timers = new Map();
  let ids = 1;
  const FRAME = 1000 / 60;
  const nextFrame = () => (Math.floor(clock / FRAME + 1e-6) + 1) * FRAME;
  const drain = () => new Promise((r) => setImmediate(r));
  let crashed = null;
  const guarded = (run) => {
    try {
      run();
    } catch (e) {
      // (An error nobody caught: what the iPhone's own handler would be given.)
      fatal(e);
    }
  };
  const fatal = (e) => {
    if (phone.onError) phone.onError(e);
    complain("fatal", e?.stack ?? e);
    crashed ??= e;
  };
  /** Lets `ms` go by. */
  const wait = async (ms) => {
    const until = clock + ms;
    await drain();
    for (;;) {
      let first = null;
      for (const t of tasks) if (!first || t.at < first.at || (t.at === first.at && t.order < first.order)) first = t;
      if (!first || first.at > until) break;
      tasks.splice(tasks.indexOf(first), 1);
      clock = Math.max(clock, first.at);
      guarded(first.run);
      await drain();
    }
    clock = Math.max(clock, until);
  };

  // ---- The JavaScript side's world ----
  const world = {};
  vm.createContext(world);
  const inside = (code) => vm.runInContext(code, world);
  world.__now = () => started + clock;
  const Promised = inside("Promise");
  inside(`{
    const Real = Date, now = __now;
    globalThis.Date = class Date extends Real {
      constructor(...at) { super(...(at.length ? at : [now()])); }
      static now() { return now(); }
    };
    let seed = ${seed};
    Math.random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    globalThis.global = globalThis; globalThis.window = globalThis; globalThis.self = globalThis;
  }`);
  const nativeError = (at) => (e) => fatal(Object.assign(e instanceof Error || e?.stack ? e : new Error(String(e)), { at }));
  process.on("unhandledRejection", (e) => complain("rejection", e?.stack ?? e));
  Object.assign(world, {
    nativePerformanceNow: () => clock,
    nativeLoggingHook: (words, level) => {
      if (level >= 2) complain(level >= 3 ? "error" : "warn", words);
      else log("log", words);
    },
    RN$Bridgeless: true,
    // (Hermes's own: with it, React Native keeps the engine's promises.)
    __nativeComponentRegistry__hasComponent: () => true,
    atob,
    btoa,
    TextEncoder,
    HermesInternal: { hasPromise: () => true, enablePromiseRejectionTracker: () => {}, getRuntimeProperties: () => ({ "OSS Release Version": "1.0.0" }), getInstrumentedStats: () => ({}) },
    setTimeout: (run, ms, ...args) => {
      const id = ids++;
      timers.set(id, later(() => (timers.delete(id), run(...args)), ms));
      return id;
    },
    clearTimeout: (id) => {
      const t = timers.get(id);
      if (t) tasks.splice(tasks.indexOf(t) >>> 0, tasks.includes(t) ? 1 : 0);
      timers.delete(id);
    },
    setInterval: (run, ms, ...args) => {
      const id = ids++;
      const again = () => {
        timers.set(id, later(again, Math.max(1, ms)));
        run(...args);
      };
      timers.set(id, later(again, Math.max(1, ms)));
      return id;
    },
    requestAnimationFrame: (run) => {
      const id = ids++;
      timers.set(id, later(() => (timers.delete(id), run(clock)), nextFrame() - clock));
      return id;
    },
  });
  world.clearInterval = world.clearTimeout;
  world.cancelAnimationFrame = world.clearTimeout;
  world.nativeRuntimeScheduler = (() => {
    let priority = 3;
    const run = (task) => {
      if (!task.callback) return;
      const was = priority;
      priority = task.priority;
      const go = task.callback;
      task.callback = null;
      try {
        const more = go(false);
        if (typeof more === "function") {
          task.callback = more;
          later(() => run(task));
        }
      } finally {
        priority = was;
      }
    };
    return {
      unstable_ImmediatePriority: 1,
      unstable_UserBlockingPriority: 2,
      unstable_NormalPriority: 3,
      unstable_LowPriority: 4,
      unstable_IdlePriority: 5,
      unstable_scheduleCallback: (p, callback) => {
        const task = { priority: p, callback };
        later(() => run(task));
        return task;
      },
      unstable_cancelCallback: (task) => {
        if (task) task.callback = null;
      },
      unstable_shouldYield: () => false,
      unstable_requestPaint: () => {},
      unstable_now: () => clock,
      unstable_getCurrentPriorityLevel: () => priority,
    };
  })();
  const callables = {};
  world.RN$registerCallableModule = (name, make) => (callables[name] = make);
  world.RN$isRuntimeReady = () => true;
  const tellDevice = (event, body) => later(() => callables.RCTDeviceEventEmitter?.().emit(event, body));

  // ---- Fonts, for how wide words are ----
  const faces = {};
  for (const [name, file] of Object.entries(fonts)) if (existsSync(file)) faces[name] = fontkit.openSync(file);
  const isEmoji = (ch) => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(ch);
  const cuts = new Intl.Segmenter("en", { granularity: "grapheme" });
  const widths = new Map();
  /** How wide `ch` is, as a share of the letters' size. */
  const wide = (ch, face) => {
    const key = face + ch;
    let w = widths.get(key);
    if (w === undefined) {
      if (/^[\u200b-\u200d\u2060\ufe0f]$/.test(ch)) w = 0;
      else if (isEmoji(ch)) w = 1.25;
      else {
        const f = faces[face] ?? faces.regular;
        const g = f.glyphForCodePoint(ch.codePointAt(0));
        w = (g.id ? g : faces.regular.glyphForCodePoint(ch.codePointAt(0))).advanceWidth / (g.id ? f : faces.regular).unitsPerEm;
        // (`wider`: the iPhone's own letters may run a little wider than those here.)
        if (face === "regular" || face === "bold") w *= wider;
      }
      widths.set(key, w);
    }
    return w;
  };
  const faceOf = (s) => (s.fontFamily && s.fontFamily !== "System" ? s.fontFamily : Number(s.fontWeight === "bold" ? 700 : s.fontWeight || 400) >= 600 ? "bold" : "regular");
  /** A line's own height: what the font asks for. */
  const tall = (s) => {
    if (s.lineHeight) return s.lineHeight * s.grow;
    const f = faces[faceOf(s)] ?? faces.regular;
    const own = s.fontFamily && s.fontFamily !== "System" ? (f.ascent - f.descent + f.lineGap) / f.unitsPerEm : 1.193;
    return own * s.fontSize * s.grow;
  };

  // ---- The tree of views ----
  const nodes = new Map(); // tag → its newest node
  const animated = new Map(); // tag → what the native driver set on its view: {opacity, transform, …}
  let root = null;
  const make = (tag, name, rootTag, props, handle) => {
    const n = { tag, name, props: { ...props }, handle, kids: [], frame: null };
    phone.onMake?.(n);
    return n;
  };
  const merged = (was, now) => {
    const p = { ...was };
    for (const [k, v] of Object.entries(now ?? {})) if (v === null || v === undefined) delete p[k];
    else p[k] = v;
    return p;
  };
  const clone = (n, { props, kids }) => ({ tag: n.tag, name: n.name, handle: n.handle, props: props ? merged(n.props, props) : n.props, kids: kids ? [] : n.kids.slice(), frame: n.frame, told: n.told });
  const newest = (n) => nodes.get(typeof n === "number" ? n : n?.tag) ?? n;
  const isText = (n) => n.name === "RCTText" || n.name === "Paragraph" || n.name === "RCTParagraph";

  /** The runs of letters in a text, each with its style. */
  const runsOf = (n, from = {}) => {
    const p = n.props;
    const s = { ...from };
    for (const k of ["fontSize", "fontFamily", "fontWeight", "letterSpacing", "lineHeight", "textTransform", "color", "allowFontScaling", "maxFontSizeMultiplier", "textShadowRadius", "textShadowOffset"]) if (p[k] !== undefined && p[k] !== null) s[k] = p[k];
    s.fontSize ??= 14;
    s.grow = s.allowFontScaling === false ? 1 : Math.min(text, s.maxFontSizeMultiplier > 0 ? s.maxFontSizeMultiplier : Infinity);
    return n.kids.flatMap((k) => (k.name === "RCTRawText" ? [{ text: s.textTransform === "uppercase" ? String(k.props.text).toUpperCase() : String(k.props.text), s }] : runsOf(k, s)));
  };
  const textOf = (n) => (n.name === "RCTRawText" ? String(n.props.text ?? "") : n.kids.map(textOf).join(""));
  /** The lines a text falls into in `room` points, each {text, width, height}; words that don't fit are broken. */
  const linesOf = (runs, room, scale = 1) => {
    const lines = [];
    let line = { text: "", width: 0, height: 0, trail: 0 };
    let word = []; // [ch, width, height]
    let broke = false;
    const end = () => {
      lines.push(line);
      line = { text: "", width: 0, height: 0, trail: 0 };
    };
    const lay = () => {
      const w = word.reduce((sum, [, x]) => sum + x, 0);
      if (line.text && line.width + line.trail + w > room + 0.01) end();
      if (w > room + 0.01) broke = true;
      for (const [ch, x, h] of word) {
        if (line.text && line.width + line.trail + x > room + 0.01) end();
        line.width += line.trail + x;
        line.trail = 0;
        line.text += ch;
        line.height = Math.max(line.height, h);
      }
      word = [];
    };
    for (const { text: t, s } of runs) {
      const size = s.fontSize * s.grow * scale;
      const h = tall(s) * scale;
      const face = faceOf(s);
      for (const { segment: ch } of cuts.segment(t)) {
        if (ch === "\n") {
          lay();
          line.height ||= h;
          end();
          continue;
        }
        const x = (/^\s$/.test(ch) && ch !== "\u00a0" ? wide(" ", face) : [...ch].length > 1 && isEmoji(ch) ? 1.25 : wide(ch, face)) * size + (s.letterSpacing ?? 0) * s.grow * scale;
        if (/^\s$/.test(ch) && ch !== "\u00a0") {
          lay();
          line.trail += x;
          line.text += ch;
          line.height = Math.max(line.height, h);
        } else {
          word.push([ch, x, h]);
          if (/[-–—\/]$/.test(ch) && ch !== "\u2011") lay();
        }
      }
    }
    lay();
    if (line.text || !lines.length) lines.push(line);
    return Object.assign(lines, { broke });
  };
  /** How big a text wants to be in `room` points. */
  const measured = (n, room) => {
    let runs = runsOf(n);
    // (An empty text is as big as an "I", or it would have no height at all: ParagraphShadowNode::measureContent.)
    if (!runs.some((r) => r.text)) runs = [{ text: "I", s: runs[0]?.s ?? runsOf({ ...n, kids: [{ name: "RCTRawText", props: { text: "I" } }] })[0].s }];
    let lines = linesOf(runs, room);
    let scale = 1;
    const most = n.props.numberOfLines || Infinity;
    if (n.props.adjustsFontSizeToFit)
      // (An iPhone makes it smaller until its lines are few enough, and a word cut in two is no reason to: with room for the rest of it on the next line, that's how it stays.)
      while (lines.length > most && scale > (n.props.minimumFontScale || 0.01) + 0.005) {
        scale = Math.max(n.props.minimumFontScale || 0.01, scale - 0.02);
        lines = linesOf(runs, room, scale);
      }
    const cut = lines.length > most;
    const kept = lines.slice(0, most);
    return { lines: kept, cut, broke: lines.broke, scale, width: Math.max(0, ...kept.map((l) => l.width)), height: kept.reduce((sum, l) => sum + l.height, 0) };
  };

  // ---- Layout ----
  const config = Yoga.Config.create();
  config.setUseWebDefaults(false);
  config.setPointScaleFactor(3);
  config.setErrata(Yoga.ERRATA_ALL);
  const E = { left: Yoga.EDGE_LEFT, right: Yoga.EDGE_RIGHT, top: Yoga.EDGE_TOP, bottom: Yoga.EDGE_BOTTOM, start: Yoga.EDGE_START, end: Yoga.EDGE_END, horizontal: Yoga.EDGE_HORIZONTAL, vertical: Yoga.EDGE_VERTICAL, all: Yoga.EDGE_ALL };
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const pick = (map, v, what) => {
    if (!(v in map)) complain("layout", `${what}: ${v}`);
    return map[v];
  };
  const DIR = { column: Yoga.FLEX_DIRECTION_COLUMN, row: Yoga.FLEX_DIRECTION_ROW, "column-reverse": Yoga.FLEX_DIRECTION_COLUMN_REVERSE, "row-reverse": Yoga.FLEX_DIRECTION_ROW_REVERSE };
  const JUST = { "flex-start": Yoga.JUSTIFY_FLEX_START, center: Yoga.JUSTIFY_CENTER, "flex-end": Yoga.JUSTIFY_FLEX_END, "space-between": Yoga.JUSTIFY_SPACE_BETWEEN, "space-around": Yoga.JUSTIFY_SPACE_AROUND, "space-evenly": Yoga.JUSTIFY_SPACE_EVENLY };
  const ALIGN = { auto: Yoga.ALIGN_AUTO, "flex-start": Yoga.ALIGN_FLEX_START, center: Yoga.ALIGN_CENTER, "flex-end": Yoga.ALIGN_FLEX_END, stretch: Yoga.ALIGN_STRETCH, baseline: Yoga.ALIGN_BASELINE, "space-between": Yoga.ALIGN_SPACE_BETWEEN, "space-around": Yoga.ALIGN_SPACE_AROUND };
  const WRAP = { wrap: Yoga.WRAP_WRAP, nowrap: Yoga.WRAP_NO_WRAP, "wrap-reverse": Yoga.WRAP_WRAP_REVERSE };
  const setting = {
    flex: (y, v) => y.setFlex(v),
    flexGrow: (y, v) => y.setFlexGrow(v),
    flexShrink: (y, v) => y.setFlexShrink(v),
    flexBasis: (y, v) => y.setFlexBasis(v),
    flexDirection: (y, v) => y.setFlexDirection(pick(DIR, v, "flexDirection")),
    flexWrap: (y, v) => y.setFlexWrap(pick(WRAP, v, "flexWrap")),
    justifyContent: (y, v) => y.setJustifyContent(pick(JUST, v, "justifyContent")),
    alignItems: (y, v) => y.setAlignItems(pick(ALIGN, v, "alignItems")),
    alignSelf: (y, v) => y.setAlignSelf(pick(ALIGN, v, "alignSelf")),
    alignContent: (y, v) => y.setAlignContent(pick(ALIGN, v, "alignContent")),
    position: (y, v) => y.setPositionType(pick({ absolute: Yoga.POSITION_TYPE_ABSOLUTE, relative: Yoga.POSITION_TYPE_RELATIVE, static: Yoga.POSITION_TYPE_STATIC }, v, "position")),
    display: (y, v) => y.setDisplay(pick({ flex: Yoga.DISPLAY_FLEX, none: Yoga.DISPLAY_NONE }, v, "display")),
    overflow: (y, v) => y.setOverflow(pick({ visible: Yoga.OVERFLOW_VISIBLE, hidden: Yoga.OVERFLOW_HIDDEN, scroll: Yoga.OVERFLOW_SCROLL }, v, "overflow")),
    aspectRatio: (y, v) => y.setAspectRatio(Number(v)),
    gap: (y, v) => y.setGap(Yoga.GUTTER_ALL, v),
    rowGap: (y, v) => y.setGap(Yoga.GUTTER_ROW, v),
    columnGap: (y, v) => y.setGap(Yoga.GUTTER_COLUMN, v),
    margin: (y, v) => y.setMargin(E.all, v),
    padding: (y, v) => y.setPadding(E.all, v),
    borderWidth: (y, v) => y.setBorder(E.all, v),
  };
  for (const k of ["width", "height", "minWidth", "minHeight", "maxWidth", "maxHeight"]) setting[k] = (y, v) => y[`set${cap(k)}`](v);
  for (const k of ["left", "right", "top", "bottom", "start", "end"]) setting[k] = (y, v) => y.setPosition(E[k], v);
  for (const k of ["left", "right", "top", "bottom", "start", "end", "horizontal", "vertical"]) {
    setting[`margin${cap(k)}`] = (y, v) => y.setMargin(E[k], v);
    setting[`padding${cap(k)}`] = (y, v) => y.setPadding(E[k], v);
    setting[`border${cap(k)}Width`] = (y, v) => y.setBorder(E[k], v);
  }
  const LAID = new Set(Object.keys(setting));
  let measuring = new Map();
  const build = (n) => {
    const y = Yoga.Node.create(config);
    for (const [k, v] of Object.entries(n.props))
      if (LAID.has(k))
        try {
          setting[k](y, v);
        } catch (e) {
          complain("layout", `${k}: ${JSON.stringify(v)} (${e.message}) on ${n.name} ${n.props.accessibilityLabel ?? ""}`);
        }
    if (n.name === "RCTScrollView") y.setOverflow(Yoga.OVERFLOW_SCROLL);
    n.y = y;
    if (isText(n)) {
      y.setMeasureFunc((w, wMode, h, hMode) => {
        const m = measured(n, wMode === Yoga.MEASURE_MODE_UNDEFINED ? Infinity : w);
        const up = (x) => Math.ceil(x * 3 - 0.001) / 3;
        return { width: wMode === Yoga.MEASURE_MODE_EXACTLY ? w : Math.min(up(m.width), wMode === Yoga.MEASURE_MODE_UNDEFINED ? Infinity : w), height: hMode === Yoga.MEASURE_MODE_EXACTLY ? h : Math.min(up(m.height), hMode === Yoga.MEASURE_MODE_AT_MOST ? h : Infinity) };
      });
    } else if (/TextInput/.test(n.name)) y.setMeasureFunc((w) => ({ width: Number.isFinite(w) ? w : 100, height: Math.ceil((n.props.fontSize ?? 14) * 1.2) }));
    else n.kids.forEach((k, i) => y.insertChild(build(k), i));
    return y;
  };
  const placed = (n, parent) => {
    const l = n.y.getComputedLayout();
    const was = n.frame;
    n.frame = { x: l.left, y: l.top, width: l.width, height: l.height };
    n.shown = n.props.display !== "none";
    n.parent = parent;
    n.y = null;
    nodes.set(n.tag, n);
    if (n.props.onLayout && (!n.told || ["x", "y", "width", "height"].some((k) => n.told[k] !== n.frame[k]))) {
      n.told = n.frame;
      const layout = { ...n.frame };
      later(() => tell(n, "topLayout", { layout, target: n.tag }, DEFAULT));
    }
    if (n.name === "RNCSafeAreaProvider" && (!was || was.width !== n.frame.width || was.height !== n.frame.height)) {
      const all = { ...room };
      later(() => tell(n, "topInsetsChange", { insets: all, verticalCornerAdaptedInsets: all, horizontalCornerAdaptedInsets: all, frame: { x: 0, y: 0, width: n.frame.width, height: n.frame.height } }, DEFAULT));
    }
    if (n.name === "RCTImageView" && n.props.source && !n.loaded) {
      n.loaded = true;
      const src = n.props.source[0] ?? {};
      later(() => tell(n, "topLoadStart", {}, DEFAULT));
      later(() => tell(n, src.uri && phone.pictures ? "topLoad" : "topError", src.uri && phone.pictures ? { source: { uri: src.uri, width: 800, height: 600 } } : { error: "no pictures here" }, DEFAULT), 60);
      later(() => tell(n, "topLoadEnd", {}, DEFAULT), 61);
    }
    if (!isText(n)) for (const k of n.kids) placed(k, n);
  };
  let commits = 0;
  let rootHandle = null;
  /** What a finger resting on the page would be on, at points all over it, where something would listen to it (`by`). */
  const restable = () => {
    const spots = [];
    for (let i = 1; i < 8; i++)
      for (let j = 1; j < 16; j++) {
        const [x, y] = [(width * i) / 8, (height * j) / 16];
        const n = at(x, y);
        let by = n;
        while (by && !by.handle?.memoizedProps?.onStartShouldSetResponder) by = by.parent;
        if (by) spots.push({ x, y, n, by });
      }
    return spots;
  };
  let lifted = -Infinity; // (When the last finger was lifted.)

  const complete = (kids) => {
    commits++;
    const before = new Set(nodes.keys());
    // (What's taken away as a finger lifts, or right after a tap, is what that finger asked for.)
    const spots = phone.onTaken && root && !down.size && clock - lifted > 700 ? restable() : [];
    root = { tag: 1, name: "Root", props: {}, kids, frame: { x: 0, y: 0, width, height }, shown: true };
    const y = Yoga.Node.create(config);
    y.setWidth(width);
    y.setHeight(height);
    kids.forEach((k, i) => y.insertChild(build(k), i));
    y.calculateLayout(width, height, Yoga.DIRECTION_LTR);
    nodes.clear();
    nodes.set(1, root);
    for (const k of kids) placed(k, root);
    y.freeRecursive();
    for (const tag of before) if (!nodes.has(tag)) animated.delete(tag);
    const gone = spots.filter(({ n }) => !nodes.has(n.tag));
    if (gone.length) phone.onTaken(gone, clock - lifted);
    phone.onCommit?.();
  };

  // ---- Where things are ----
  const still1 = [1, 0, 0, 1, 0, 0];
  const times = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  const over = (m, [x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const back = ([a, b, c, d, e, f]) => {
    const det = a * d - b * c;
    return Math.abs(det) < 1e-9 ? null : [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
  };
  const angle = (v) => (typeof v === "number" ? v : /deg$/.test(v) ? (parseFloat(v) * Math.PI) / 180 : parseFloat(v));
  /** A transform's matrix, about the middle of a `w` by `h` view. */
  const matrix = (list, w, h) => {
    let m = still1;
    for (const t of list ?? []) {
      const [k, v] = Object.entries(t)[0];
      const len = (x, of) => (typeof x === "string" && x.endsWith("%") ? (parseFloat(x) / 100) * of : Number(x));
      if (k === "translateX") m = times(m, [1, 0, 0, 1, len(v, w), 0]);
      else if (k === "translateY") m = times(m, [1, 0, 0, 1, 0, len(v, h)]);
      else if (k === "translate") m = times(m, [1, 0, 0, 1, len(v[0], w), len(v[1] ?? 0, h)]);
      else if (k === "scale") m = times(m, [v, 0, 0, v, 0, 0]);
      else if (k === "scaleX") m = times(m, [v, 0, 0, 1, 0, 0]);
      else if (k === "scaleY") m = times(m, [1, 0, 0, v, 0, 0]);
      else if (k === "rotate" || k === "rotateZ") {
        const a = angle(v);
        m = times(m, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]);
      } else if (k === "skewX") m = times(m, [1, 0, Math.tan(angle(v)), 1, 0, 0]);
      else if (k === "skewY") m = times(m, [1, Math.tan(angle(v)), 0, 1, 0, 0]);
      else complain("transform", `${k} isn't one this stand-in knows`);
    }
    return times(times([1, 0, 0, 1, w / 2, h / 2], m), [1, 0, 0, 1, -w / 2, -h / 2]);
  };
  const live = (n, k) => animated.get(n.tag)?.[k] ?? n.props[k];
  const scrolled = (n) => (n?.name === "RCTScrollView" ? (scrolls.get(n.tag) ?? { x: 0, y: 0 }) : { x: 0, y: 0 });
  const scrolls = new Map();
  /** From a view's own points to the window's, as it's drawn just now (`drawn`), or as the shadow tree has it, which is what measuring goes by. */
  const toWindow = (n, drawn = true) => {
    let m = still1;
    for (let at = n; at && at.frame; at = at.parent) {
      const own = matrix(drawn ? live(at, "transform") : at.props.transform, at.frame.width, at.frame.height);
      const s = scrolled(at.parent);
      m = times([1, 0, 0, 1, at.frame.x - s.x, at.frame.y - s.y], times(own, m));
    }
    return m;
  };
  const boxOf = (n, drawn = true) => {
    const m = toWindow(n, drawn);
    const { width: w, height: h } = n.frame;
    const at = [[0, 0], [w, 0], [0, h], [w, h]].map((p) => over(m, p));
    const [xs, ys] = [at.map((p) => p[0]), at.map((p) => p[1])];
    return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
  };
  /** How much of a view's color is left, all its parents' opacities counted. */
  const seen = (n) => {
    let o = 1;
    for (let at = n; at; at = at.parent) {
      if (!at.shown) return 0;
      o *= Number(live(at, "opacity") ?? 1);
    }
    return o;
  };
  const painted = (n) => n.kids.map((k, i) => [k, i]).sort(([a, i], [b, j]) => (live(a, "zIndex") ?? 0) - (live(b, "zIndex") ?? 0) || i - j).map(([k]) => k);
  /** What a finger at a point (in the parent's points) lands on: React Native's own hit test for iOS (RCTViewComponentView's betterHitTest). */
  const hit = (n, [x, y]) => {
    if (!n.shown || isRaw(n)) return null;
    const own = matrix(live(n, "transform"), n.frame.width, n.frame.height);
    const inv = back(times([1, 0, 0, 1, n.frame.x, n.frame.y], own));
    if (!inv) return null;
    const p = over(inv, [x, y]);
    const mode = n.props.pointerEvents ?? "auto";
    if (mode === "none") return null;
    const given = n.props.hitSlop ?? {};
    const slop = typeof given === "number" ? { left: given, right: given, top: given, bottom: given } : given;
    const within = p[0] >= -(slop.left ?? 0) && p[1] >= -(slop.top ?? 0) && p[0] < n.frame.width + (slop.right ?? 0) && p[1] < n.frame.height + (slop.bottom ?? 0);
    const inBounds = p[0] >= 0 && p[1] >= 0 && p[0] < n.frame.width && p[1] < n.frame.height;
    if (mode === "box-only") return within ? n : null;
    if (Number(live(n, "opacity") ?? 1) < 0.01) return null;
    const clips = n.props.overflow === "hidden" || n.props.overflow === "scroll" || n.name === "RCTScrollView";
    if (clips && !within) return null;
    void inBounds;
    if (!isText(n)) {
      const s = scrolled(n);
      for (const k of painted(n).reverse()) {
        const found = hit(k, [p[0] + s.x, p[1] + s.y]);
        if (found) return found;
      }
    }
    return within && mode !== "box-none" ? n : null;
  };
  const isRaw = (n) => n.name === "RCTRawText" || n.name === "RCTVirtualText";
  const at = (x, y) => {
    for (const k of painted(root).reverse()) {
      const found = hit(k, [x, y]);
      if (found) return found;
    }
    return null;
  };

  // ---- Events ----
  const [DISCRETE, CONTINUOUS, DEFAULT, IDLE] = [2, 8, 32, 268435456];
  let priority = DEFAULT;
  let handler = null;
  const tell = (n, type, body, how = DISCRETE) => {
    const now = nodes.get(n.tag);
    if (!handler) return;
    const was = priority;
    priority = how;
    try {
      // (A view that's gone by now: an iPhone still tells React, but not of which view (EventEmitter.cpp, UIManagerBinding.cpp),
      // and React then does nothing with it: ReactFabric's dispatchEvent.)
      if (!now) handler(null, type, { ...body, target: undefined });
      else handler(now.handle, type, { ...body, target: body.target ?? n.tag });
      for (const e of events.get(`${n.tag} ${type.replace(/^top/, "on")}`) ?? []) e(body);
    } finally {
      priority = was;
    }
  };
  const boxIn = (n, m) => {
    void m;
    return n.frame;
  };
  const windowBox = (n) => {
    const now = newest(n);
    if (!now?.frame || !nodes.has(now.tag)) return null;
    return boxOf(now, false);
  };
  world.nativeFabricUIManager = {
    registerEventHandler: (run) => (handler = run),
    createNode: make,
    cloneNode: (n) => clone(n, {}),
    cloneNodeWithNewChildren: (n, kids) => {
      const c = clone(n, { kids: true });
      if (Array.isArray(kids)) c.kids = kids.slice();
      return c;
    },
    cloneNodeWithNewProps: (n, props) => clone(n, { props }),
    cloneNodeWithNewChildrenAndProps: (n, a, b) => {
      const c = clone(n, { props: b ?? a, kids: true });
      if (b && Array.isArray(a)) c.kids = a.slice();
      return c;
    },
    createChildSet: () => [],
    appendChild: (n, k) => (n.kids.push(k), n),
    appendChildToSet: (set, k) => void set.push(k),
    completeRoot: (_tag, kids) => complete(kids),
    measure: (n, tellIt) => {
      const now = newest(n);
      const b = windowBox(n);
      if (!b) return tellIt(0, 0, 0, 0, 0, 0);
      tellIt(now.frame.x, now.frame.y, now.frame.width, now.frame.height, b.x, b.y);
    },
    measureInWindow: (n, tellIt) => {
      const b = windowBox(n);
      if (!b) return tellIt(0, 0, 0, 0);
      tellIt(b.x, b.y, b.width, b.height);
    },
    measureLayout: (n, of, fail, tellIt) => {
      const [a, b] = [windowBox(n), windowBox(of)];
      if (!a || !b) return fail();
      tellIt(a.x - b.x, a.y - b.y, a.width, a.height);
    },
    getBoundingClientRect: (n, transformed) => {
      const now = newest(n);
      if (!now?.frame) return null;
      const b = transformed ? windowBox(n) : boxIn(now);
      return b ? [b.x, b.y, b.width, b.height] : null;
    },
    configureNextLayoutAnimation: (_config, done) => later(() => done?.(), 300),
    sendAccessibilityEvent: () => {},
    findShadowNodeByTag_DEPRECATED: (tag) => nodes.get(tag) ?? null,
    findNodeAtPoint: (_n, x, y, tellIt) => tellIt(at(x, y)?.handle ?? null),
    setNativeProps: (n, props) => {
      const now = nodes.get(n.tag);
      if (now) now.props = merged(now.props, props);
    },
    dispatchCommand: (n, name, args) => command(newest(n), name, args),
    compareDocumentPosition: (a, b) => {
      const [x, y] = [newest(a), newest(b)];
      for (let p = y?.parent; p; p = p.parent) if (p.tag === x?.tag) return 20;
      for (let p = x?.parent; p; p = p.parent) if (p.tag === y?.tag) return 10;
      return x?.tag === y?.tag ? 0 : 4;
    },
    setIsJSResponder: (n, on) => {
      if (on) holder = n;
      else if (holder?.tag === n.tag) holder = null;
    },
    unstable_DefaultEventPriority: DEFAULT,
    unstable_DiscreteEventPriority: DISCRETE,
    unstable_ContinuousEventPriority: CONTINUOUS,
    unstable_IdleEventPriority: IDLE,
    unstable_getCurrentEventPriority: () => priority,
  };
  let focused = null;
  const command = (n, name, args) => {
    if (!n) return;
    if (name === "focus") {
      focused = n.tag;
      tell(n, "topFocus", { target: n.tag });
      tellDevice("keyboardWillShow", { duration: 250, easing: "keyboard", endCoordinates: { screenX: 0, screenY: height - 336, width, height: 336 }, startCoordinates: { screenX: 0, screenY: height, width, height: 336 } });
      later(() => tellDevice("keyboardDidShow", { duration: 250, easing: "keyboard", endCoordinates: { screenX: 0, screenY: height - 336, width, height: 336 } }), 250);
    } else if (name === "blur") {
      if (focused !== n.tag) return;
      focused = null;
      tell(n, "topBlur", { target: n.tag });
      tell(n, "topEndEditing", { text: n.props.text ?? "" });
      tellDevice("keyboardWillHide", { duration: 250, easing: "keyboard", endCoordinates: { screenX: 0, screenY: height, width, height: 336 } });
      later(() => tellDevice("keyboardDidHide", { duration: 250, easing: "keyboard", endCoordinates: { screenX: 0, screenY: height, width, height: 336 } }), 250);
    } else if (name === "setTextAndSelection") {
      if (args[1] !== null && args[1] !== undefined) typed.set(n.tag, args[1]);
    } else if (name === "scrollTo") scrollTo(n, args[0], args[1]);
    else if (name === "scrollToEnd") scrollTo(n, 0, Infinity);
    else log("command", `${n.name} ${name} ${JSON.stringify(args)}`);
  };
  const typed = new Map();
  const scrollTo = (n, x, y) => {
    const inside = n.kids[0]?.frame ?? { width: 0, height: 0 };
    const to = { x: Math.max(0, Math.min(x, inside.width - n.frame.width)), y: Math.max(0, Math.min(y, inside.height - n.frame.height)) };
    scrolls.set(n.tag, to);
    const body = { contentOffset: to, contentInset: { top: 0, left: 0, bottom: 0, right: 0 }, contentSize: { width: inside.width, height: inside.height }, layoutMeasurement: { width: n.frame.width, height: n.frame.height }, zoomScale: 1 };
    later(() => tell(n, "topScroll", body, CONTINUOUS));
  };

  // ---- Fingers ----
  const down = new Map(); // id → {node, x, y}
  let holder = null; // (The view that React Native gives what a finger does.)
  const touches = (type, changed) => {
    const each = (id, f) => {
      const b = nodes.has(f.node.tag) ? boxOf(nodes.get(f.node.tag)) : { x: 0, y: 0 };
      return { identifier: id, target: f.node.tag, pageX: f.x, pageY: f.y, screenX: f.x, screenY: f.y, locationX: f.x - b.x, locationY: f.y - b.y, timestamp: clock, force: 0 };
    };
    const all = [...down].map(([id, f]) => each(id, f));
    const ch = changed.map((id) => each(id, down.get(id)));
    const left = /End|Cancel/.test(type) ? all.filter((t) => !changed.includes(t.identifier)) : all;
    const byView = new Map();
    for (const id of changed) byView.set(down.get(id).node.tag, down.get(id).node);
    for (const [tag, n] of byView)
      guarded(() => {
        const mine = ch.filter((t) => t.target === tag);
        tell(n, type, { ...mine[0], touches: left, changedTouches: ch, targetTouches: left.filter((t) => t.target === tag) }, /Move/.test(type) ? CONTINUOUS : DISCRETE);
      });
  };
  // `phone.thumb`: how long a thumb rests on the page after each touch (ms), here and there, sooner or later, on whatever listens there but a button.
  let rests = 0;
  let resting = false;
  const rest = () => {
    if (!phone.thumb) return;
    const nth = ++rests;
    later(() => {
      if (nth !== rests || down.size) return;
      // (Nor on Oo, which a tap on the title screen opens the looks of: it's a page that's rested on, not a small thing.)
      const spots = restable().filter(({ by }) => !by.props.accessibilityLabel && !/button/.test(by.props.accessibilityRole ?? "") && by.frame.width * by.frame.height > 40_000);
      if (!spots.length) return;
      const { x, y } = spots[(nth * 7) % spots.length];
      finger.down([{ x, y }]);
      resting = true;
      later(() => (nth === rests && resting ? finger.up() : undefined), phone.thumb);
    }, 250 + ((nth * 430) % 2600));
  };
  const finger = {
    /** `spots`: [{x, y, id}], fingers coming down at once. */
    down: (spots) => {
      if (resting) finger.up();
      const ids = [];
      for (const { x, y, id = 1 } of spots) {
        const n = at(x, y);
        if (!n) continue;
        down.set(id, { node: n, x, y });
        ids.push(id);
      }
      if (ids.length) touches("topTouchStart", ids);
      return ids.length;
    },
    move: (spots) => {
      const ids = [];
      for (const { x, y, id = 1 } of spots) {
        const f = down.get(id);
        if (!f) continue;
        Object.assign(f, { x, y });
        ids.push(id);
      }
      if (ids.length) touches("topTouchMove", ids);
    },
    up: () => {
      const ids = [...down.keys()];
      // (What says nothing itself is named by what it was in.)
      const under = [...down.values()]
        .map(({ node: n, x, y }) => {
          const told = (m) => m && (textOf(m) || m.props.accessibilityLabel || m.props.testID);
          let in_ = n;
          while (in_ && !told(in_)) in_ = in_.up ?? in_.parent;
          return `${n === in_ ? "" : `${n.name} at ${Math.round(x)}, ${Math.round(y)} in `}${String(told(in_) ?? "nothing").slice(0, 80)}`;
        })
        .join(", ");
      if (ids.length) touches("topTouchEnd", ids);
      down.clear();
      lifted = clock;
      resting = false;
      rest();
      if (holder) complain("error", `a finger that's never let go of: what it came down on (${under}) was taken away before it lifted, and on an iPhone the next tap is lost`);
      holder = null;
    },
  };

  // ---- The native driver ----
  const parts = new Map(); // tag → an animated node
  const running = new Map(); // animation id → {step}
  const events = new Map();
  const valueOf = (tag) => {
    const n = parts.get(tag);
    if (!n) return 0;
    const c = n.config;
    const input = (i) => valueOf(c.input[i]);
    switch (c.type) {
      case "value":
        return n.value + n.offset;
      case "interpolation":
        return between(c, valueOf(n.parents[0]));
      case "addition":
        return c.input.reduce((s, _t, i) => s + input(i), 0);
      case "subtraction":
        return input(0) - input(1);
      case "multiplication":
        return c.input.reduce((s, _t, i) => s * input(i), 1);
      case "division":
        return input(0) / input(1);
      case "modulus": {
        const v = valueOf(c.input);
        return ((v % c.modulus) + c.modulus) % c.modulus;
      }
      default:
        complain("driver", `an animated ${c.type}, which this stand-in doesn't know`);
        return 0;
    }
  };
  const between = ({ inputRange: a, outputRange: b, outputType, extrapolateLeft, extrapolateRight }, x) => {
    let i = 1;
    while (i < a.length - 1 && a[i] < x) i++;
    const [x0, x1, y0, y1] = [a[i - 1], a[i], b[i - 1], b[i]];
    let v = x;
    if (v < x0) {
      if (extrapolateLeft === "identity") return v;
      if (extrapolateLeft === "clamp") v = x0;
    }
    if (v > x1) {
      if (extrapolateRight === "identity") return v;
      if (extrapolateRight === "clamp") v = x1;
    }
    const t = x1 === x0 ? (v <= x0 ? 0 : 1) : (v - x0) / (x1 - x0);
    if (outputType === "color") {
      const part = (c, s) => (c >>> s) & 255;
      return ([24, 16, 8, 0].reduce((sum, s) => sum + ((Math.round(part(y0, s) + (part(y1, s) - part(y0, s)) * Math.min(1, Math.max(0, t))) & 255) << s) * 1, 0) >>> 0);
    }
    if (typeof y0 !== "number" || typeof y1 !== "number") {
      complain("driver", `an animated value from ${JSON.stringify(y0)} to ${JSON.stringify(y1)}`);
      return y0;
    }
    return y0 + (y1 - y0) * t;
  };
  const styleOf = (tag) => {
    const { config: c } = parts.get(tag);
    if (c.type === "transform") return c.transforms.map((t) => ({ [t.property]: t.type === "animated" ? valueOf(t.nodeTag) : t.value }));
    if (c.type === "style" || c.type === "object") {
      const out = {};
      for (const [k, t] of Object.entries(c.style ?? c.value ?? {})) {
        const p = parts.get(t);
        if (!p) complain("driver", `${k} is animated by nothing`);
        else out[k] = p.config.type === "transform" ? styleOf(t) : valueOf(t);
      }
      return out;
    }
    return valueOf(tag);
  };
  const apply = (p) => {
    if (!p.view) return;
    const set = {};
    for (const [k, t] of Object.entries(p.config.props)) {
      const made = parts.get(t);
      if (!made) complain("driver", `${k} is animated by nothing`);
      else if (k === "style") Object.assign(set, styleOf(t));
      else set[k] = valueOf(t);
    }
    for (const [k, v] of Object.entries(set)) if (typeof v === "number" && !Number.isFinite(v)) complain("driver", `${k} animated to ${v}`);
    if (Array.isArray(set.transform)) for (const t of set.transform) for (const [k, v] of Object.entries(t)) if (typeof v === "number" && !Number.isFinite(v)) complain("driver", `${k} animated to ${v}`);
    animated.set(p.view, { ...animated.get(p.view), ...set });
  };
  /** Everything an animated value moves, all the way down to the views. */
  const moved = (tag, done = new Set()) => {
    if (done.has(tag)) return;
    done.add(tag);
    const n = parts.get(tag);
    if (!n) return;
    if (n.config.type === "props") apply(n);
    if (n.listened) {
      const value = valueOf(tag);
      tellDevice("onAnimatedValueUpdate", { tag, value, offset: n.offset ?? 0 });
    }
    for (const k of n.kids) moved(k, done);
  };
  let ticking = false;
  const tick = () => {
    ticking = false;
    for (const [id, a] of [...running]) {
      const n = parts.get(a.node);
      if (!n) {
        running.delete(id);
        continue;
      }
      const done = a.step(clock);
      moved(a.node);
      if (done) {
        running.delete(id);
        const result = { finished: true, value: n.value, offset: n.offset };
        later(() => a.end(result));
      }
    }
    keepTicking();
  };
  const keepTicking = () => {
    if (ticking || !running.size) return;
    ticking = true;
    later(tick, nextFrame() - clock);
  };
  const started1 = (n, c) => {
    let from = n.value, t0 = -1, lap = 1;
    if (c.type === "frames")
      return (t) => {
        if (t0 < 0) t0 = t;
        const i = Math.floor((t - t0) / FRAME + 1e-6);
        const f = c.frames;
        if (i + 1 >= f.length) {
          if (c.iterations === -1 || lap < (c.iterations ?? 1)) {
            t0 = t;
            lap++;
            n.value = from + f[0] * (c.toValue - from);
            return false;
          }
          n.value = from + f.at(-1) * (c.toValue - from);
          return true;
        }
        const part = (t - t0) / FRAME - i;
        n.value = from + (f[i] + (f[i + 1] - f[i]) * part) * (c.toValue - from);
        return false;
      };
    if (c.type === "spring") {
      let spent = 0, last = -1, v0 = -(c.initialVelocity ?? 0), start = from;
      const [k, d, m] = [c.stiffness, c.damping, c.mass];
      const rate = Math.sqrt(k / m), zeta = d / (2 * Math.sqrt(k * m));
      return (t) => {
        if (last < 0) last = t;
        spent += Math.min(64, t - last) / 1000;
        last = t;
        const x0 = c.toValue - start;
        let at, speed;
        if (zeta < 1) {
          const w1 = rate * Math.sqrt(1 - zeta * zeta);
          const e = Math.exp(-zeta * rate * spent);
          at = c.toValue - e * (((v0 + zeta * rate * x0) / w1) * Math.sin(w1 * spent) + x0 * Math.cos(w1 * spent));
          speed = zeta * rate * e * ((Math.sin(w1 * spent) * (v0 + zeta * rate * x0)) / w1 + x0 * Math.cos(w1 * spent)) - e * (Math.cos(w1 * spent) * (v0 + zeta * rate * x0) - w1 * x0 * Math.sin(w1 * spent));
        } else {
          const e = Math.exp(-rate * spent);
          at = c.toValue - e * (x0 + (v0 + rate * x0) * spent);
          speed = e * (v0 * (spent * rate - 1) + spent * x0 * rate * rate);
        }
        const past = c.overshootClamping && k !== 0 && (start < c.toValue ? at > c.toValue : at < c.toValue);
        n.value = at;
        if (past || (Math.abs(speed) <= c.restSpeedThreshold && (k === 0 || Math.abs(c.toValue - at) <= c.restDisplacementThreshold))) {
          n.value = c.toValue;
          if (c.iterations === -1 || lap < (c.iterations ?? 1)) {
            lap++;
            spent = 0;
            last = -1;
            n.value = start;
            return false;
          }
          return true;
        }
        return false;
      };
    }
    if (c.type === "decay") {
      let last = null;
      return (t) => {
        if (t0 < 0) t0 = t - FRAME;
        const v = from + (c.velocity / (1 - c.deceleration)) * (1 - Math.exp(-(1 - c.deceleration) * (t - t0)));
        const done = last !== null && Math.abs(last - v) < 0.1;
        last = v;
        n.value = v;
        return done;
      };
    }
    complain("driver", `an animation of the kind ${c.type}, which this stand-in doesn't know`);
    return () => true;
  };
  const stopOn = (tag) => {
    for (const [id, a] of [...running])
      if (a.node === tag) {
        running.delete(id);
        const n = parts.get(tag);
        const result = { finished: false, value: n?.value, offset: n?.offset };
        later(() => a.end(result));
      }
  };
  const NativeAnimatedModule = {
    startOperationBatch() {},
    finishOperationBatch() {},
    createAnimatedNode: (tag, c) => void parts.set(tag, { config: c, value: c.value ?? 0, offset: c.offset ?? 0, parents: [], kids: [] }),
    updateAnimatedNodeConfig: (tag, c) => {
      const n = parts.get(tag);
      if (n) n.config = c;
    },
    getValue: (tag, save) => {
      const v = valueOf(tag);
      later(() => save(v));
    },
    startListeningToAnimatedNodeValue: (tag) => {
      const n = parts.get(tag);
      if (n) n.listened = true;
    },
    stopListeningToAnimatedNodeValue: (tag) => {
      const n = parts.get(tag);
      if (n) n.listened = false;
    },
    connectAnimatedNodes: (a, b) => {
      const [p, k] = [parts.get(a), parts.get(b)];
      if (!p || !k) return complain("driver", `connecting ${a} to ${b}, which aren't both there`);
      p.kids.push(b);
      k.parents.push(a);
      dirty.add(b);
    },
    disconnectAnimatedNodes: (a, b) => {
      const [p, k] = [parts.get(a), parts.get(b)];
      if (!p || !k) return;
      p.kids.splice(p.kids.indexOf(b), 1);
      k.parents.splice(k.parents.indexOf(a), 1);
    },
    startAnimatingNode: (id, tag, c, end) => {
      const n = parts.get(tag);
      if (!n || n.config.type !== "value") return complain("driver", `animating ${tag}, a ${n?.config.type}`);
      if (running.has(id)) return;
      running.set(id, { node: tag, end, step: started1(n, c) });
      keepTicking();
    },
    stopAnimation: (id) => {
      const a = running.get(id);
      if (!a) return;
      running.delete(id);
      const n = parts.get(a.node);
      const result = { finished: false, value: n?.value, offset: n?.offset };
      later(() => a.end(result));
    },
    setAnimatedNodeValue: (tag, v) => {
      const n = parts.get(tag);
      if (!n) return complain("driver", `setting ${tag}, which isn't there`);
      stopOn(tag);
      n.value = v;
      moved(tag);
    },
    setAnimatedNodeOffset: (tag, v) => {
      const n = parts.get(tag);
      if (n) n.offset = v;
      moved(tag);
    },
    flattenAnimatedNodeOffset: (tag) => {
      const n = parts.get(tag);
      if (n) [n.value, n.offset] = [n.value + n.offset, 0];
    },
    extractAnimatedNodeOffset: (tag) => {
      const n = parts.get(tag);
      if (n) [n.value, n.offset] = [0, n.value + n.offset];
    },
    connectAnimatedNodeToView: (tag, view) => {
      const n = parts.get(tag);
      if (!n) return complain("driver", `connecting ${tag} to a view, which isn't there`);
      n.view = view;
      dirty.add(tag);
      later(settle);
    },
    disconnectAnimatedNodeFromView: (tag, view) => {
      const n = parts.get(tag);
      if (n?.view === view) n.view = null;
    },
    restoreDefaultValues: (tag) => {
      const n = parts.get(tag);
      if (n?.view) animated.delete(n.view);
    },
    dropAnimatedNode: (tag) => {
      stopOn(tag);
      parts.delete(tag);
    },
    addAnimatedEventToView: (view, name, { nativeEventPath, animatedValueTag }) => {
      const key = `${view} ${name.replace(/^top/, "on")}`;
      const run = (body) => {
        let v = body;
        for (const k of nativeEventPath) v = v?.[k];
        const n = parts.get(animatedValueTag);
        if (!n || typeof v !== "number") return;
        stopOn(animatedValueTag);
        n.value = v;
        moved(animatedValueTag);
      };
      run.tag = animatedValueTag;
      events.set(key, [...(events.get(key) ?? []), run]);
    },
    removeAnimatedEventFromView: (view, name, tag) => {
      const key = `${view} ${name.replace(/^top/, "on")}`;
      events.set(key, (events.get(key) ?? []).filter((r) => r.tag !== tag));
    },
    addListener() {},
    removeListeners() {},
  };
  const dirty = new Set();
  const settle = () => {
    for (const tag of dirty) {
      dirty.delete(tag);
      if (parts.has(tag)) moved(tag);
    }
  };

  // ---- The other native parts ----
  const shared = [];
  const felt = [];
  const announced = [];
  const nothing = () => {};
  const listens = { addListener: nothing, removeListeners: nothing };
  const constants = (c) => ({ getConstants: () => c });
  const storage = new Map(Object.entries(store));
  const window = { width, height, scale: 3, fontScale: text };
  const metrics = { insets: room, verticalCornerAdaptedInsets: room, horizontalCornerAdaptedInsets: room, frame: { x: 0, y: 0, width, height } };
  const flags = Object.fromEntries([...readFileSync(bundle, "utf8").matchAll(/createNativeFlagGetter\)\('([A-Za-z0-9_]+)', ([^)]+)\)/g)].map(([, name, v]) => [name, () => JSON.parse(v)]));
  const ui = world.nativeFabricUIManager;
  const natives = {
    NativeReactNativeFeatureFlagsCxx: flags,
    NativeDOMCxx: {
      linkRootNode: (tag, handle) => {
        rootHandle = handle;
        return { tag, name: "Root", props: {}, handle, kids: [], frame: { x: 0, y: 0, width, height } };
      },
      compareDocumentPosition: (a, b) => ui.compareDocumentPosition(a, b),
      getChildNodes: (n) => (nodes.get(n.tag)?.kids ?? []).map((k) => k.handle),
      getParentNode: (n) => {
        const up = nodes.get(n.tag)?.parent;
        return up ? (up === root ? rootHandle : up.handle) : null;
      },
      getElementById: () => null,
      isConnected: (n) => nodes.has(n.tag),
      getBorderWidth: () => [0, 0, 0, 0],
      getBoundingClientRect: (n, transformed) => ui.getBoundingClientRect(n, transformed) ?? [0, 0, 0, 0],
      getInnerSize: (n) => [newest(n).frame?.width ?? 0, newest(n).frame?.height ?? 0],
      getScrollPosition: (n) => Object.values(scrolled(newest(n))),
      getScrollSize: (n) => [newest(n).kids[0]?.frame?.width ?? 0, newest(n).kids[0]?.frame?.height ?? 0],
      getTagName: (n) => `RN:${n.name.replace(/^RCT/, "")}`,
      getTextContent: (n) => textOf(newest(n)),
      hasPointerCapture: () => false,
      releasePointerCapture: nothing,
      setPointerCapture: nothing,
      getOffset: (n) => {
        const now = newest(n);
        return [now.parent === root ? rootHandle : now.parent?.handle, now.frame?.y ?? 0, now.frame?.x ?? 0];
      },
      measure: (n, tellIt) => ui.measure(n, tellIt),
      measureInWindow: (n, tellIt) => ui.measureInWindow(n, tellIt),
      measureLayout: (n, of, fail, tellIt) => ui.measureLayout(n, of, fail, tellIt),
      setNativeProps: (n, props) => ui.setNativeProps(n, props),
    },
    PlatformConstants: constants({ isTesting: false, isDisableAnimations: false, reactNativeVersion: { major: 0, minor: 88, patch: 1, prerelease: null }, forceTouchAvailable: false, osVersion: "26.1", systemName: "iOS", interfaceIdiom: width > 700 ? "pad" : "phone", isMacCatalyst: false }),
    DeviceInfo: constants({ Dimensions: { window, screen: window }, isIPhoneX_deprecated: room.top > 20, isEdgeToEdge: false }),
    SourceCode: constants({ scriptURL: "file:///troonooz.app/main.jsbundle" }),
    AppState: { ...constants({ initialAppState: "active" }), getCurrentAppState: (ok) => later(() => ok({ app_state: "active" })), ...listens },
    StatusBarManager: { ...constants({ HEIGHT: room.top, DEFAULT_BACKGROUND_COLOR: undefined }), getHeight: (ok) => ok({ height: room.top }), setNetworkActivityIndicatorVisible: nothing, ...listens, setStyle: nothing, setHidden: nothing },
    AccessibilityManager: {
      getCurrentBoldTextState: (ok) => later(() => ok(false)),
      getCurrentGrayscaleState: (ok) => later(() => ok(false)),
      getCurrentInvertColorsState: (ok) => later(() => ok(false)),
      getCurrentReduceMotionState: (ok) => later(() => ok(still)),
      getCurrentReduceTransparencyState: (ok) => later(() => ok(false)),
      getCurrentDarkerSystemColorsState: (ok) => later(() => ok(false)),
      getCurrentPrefersCrossFadeTransitionsState: (ok) => later(() => ok(false)),
      getCurrentVoiceOverState: (ok) => later(() => ok(voiceOver)),
      setAccessibilityContentSizeMultipliers: nothing,
      setAccessibilityFocus: nothing,
      announceForAccessibility: (w) => announced.push(w),
      announceForAccessibilityWithOptions: (w) => announced.push(w),
      ...listens,
    },
    NativeAnimatedModule,
    NativeAnimatedTurboModule: NativeAnimatedModule,
    NativeMicrotasksCxx: { queueMicrotask: (run) => void Promised.resolve().then(run).catch(nativeError("a microtask")) },
    NativeIdleCallbacksCxx: { requestIdleCallback: (run) => later(() => run({ didTimeout: false, timeRemaining: () => 40 }), 1), cancelIdleCallback: nothing },
    NativePerformanceCxx: { now: () => clock, timeOrigin: () => started, reportMark: nothing, reportMeasure: nothing, getMarkTime: () => null, clearMarks: nothing, clearMeasures: nothing, getEntries: () => [], getEntriesByName: () => [], getEntriesByType: () => [], getEventCounts: () => [], getSimpleMemoryInfo: () => ({}), getReactNativeStartupTiming: () => ({}), createObserver: () => ({}), getDroppedEntriesCount: () => 0, observe: nothing, disconnect: nothing, takeRecords: () => [], getSupportedPerformanceEntryTypes: () => [], clearEventCountsForTesting: nothing },
    UIManager: { getConstants: () => ({}), getConstantsForViewManager: () => null, getDefaultEventTypes: () => [], lazilyLoadView: () => ({}) },
    ImageLoader: { ...constants({}), getSize: async () => [800, 600], getSizeWithHeaders: async () => ({ width: 800, height: 600 }), prefetchImage: async () => true, prefetchImageWithMetadata: async () => true, queryCache: async () => ({}) },
    KeyboardObserver: listens,
    SettingsManager: { ...constants({ settings: {} }), setValues: nothing, deleteValues: nothing },
    RNCAsyncStorage: {
      multiGet: (keys, done) => later(() => done(null, keys.map((k) => [k, storage.get(k) ?? null])), 3),
      multiSet: (pairs, done) => {
        for (const [k, v] of pairs) {
          if (typeof v !== "string") complain("storage", `${k} set to ${typeof v}`);
          storage.set(k, v);
        }
        later(() => done(null), 3);
      },
      multiRemove: (keys, done) => {
        for (const k of keys) storage.delete(k);
        later(() => done(null), 3);
      },
      multiMerge: (_pairs, done) => later(() => done(null), 3),
      getAllKeys: (done) => later(() => done(null, [...storage.keys()]), 3),
      clear: (done) => (storage.clear(), later(() => done(null), 3)),
    },
    RNCSafeAreaContext: constants({ initialWindowMetrics: metrics }),
    ExceptionsManager: {
      reportFatalException: (m) => complain("fatal", m),
      reportSoftException: (m) => complain("error", m),
      reportException: (d) => complain(d.isFatal ? "fatal" : "error", `${d.message}\n${(d.stack ?? []).slice(0, 8).map((f) => `  ${f.methodName} ${f.file}:${f.lineNumber}`).join("\n")}`),
      updateExceptionMessage: nothing,
      dismissRedbox: nothing,
    },
    Networking: { sendRequest: (_q, ok) => ok(1), abortRequest: nothing, clearCookies: nothing, ...listens },
    BlobModule: { ...constants({ BLOB_URI_SCHEME: "blob", BLOB_URI_HOST: null }), addNetworkingHandler: nothing, addWebSocketHandler: nothing, removeWebSocketHandler: nothing, sendOverSocket: nothing, createFromParts: nothing, release: nothing },
    WebSocketModule: { connect: nothing, send: nothing, sendBinary: nothing, ping: nothing, close: nothing, ...listens },
    FileReaderModule: { readAsDataURL: async () => "", readAsText: async () => "" },
    Vibration: { ...constants({}), vibrate: nothing, vibrateByPattern: nothing, cancel: nothing },
    Clipboard: { ...constants({}), getString: async () => "", setString: nothing },
    ActionSheetManager: {
      ...constants({}),
      showActionSheetWithOptions: nothing,
      showShareActionSheetWithOptions: (o, _fail, ok) => {
        shared.push(o.message ?? o.url);
        later(() => ok(true, "copy"), 400);
      },
      dismissActionSheet: nothing,
    },
    AlertManager: { alertWithArgs: (a) => log("alert", JSON.stringify(a)) },
    Appearance: { getColorScheme: () => "dark", setColorScheme: nothing, ...listens },
    SoundManager: { playTouchSound: nothing },
    I18nManager: { ...constants({ isRTL: false, doLeftAndRightSwapInRTL: true }), allowRTL: nothing, forceRTL: nothing, swapLeftAndRightInRTL: nothing },
    LinkingManager: { ...constants({}), getInitialURL: async () => null, canOpenURL: async () => true, openURL: async (u) => void opened.push(u), openSettings: async () => {}, ...listens },
    DevSettings: { reload: nothing, reloadWithReason: nothing, onFastRefresh: nothing, setHotLoadingEnabled: nothing, setProfilingEnabled: nothing, toggleElementInspector: nothing, addMenuItem: nothing, ...listens },
    DevMenu: { show: nothing, reload: nothing, setProfilingEnabled: nothing, setHotLoadingEnabled: nothing },
    SegmentFetcher: { fetchSegment: nothing, getSegment: nothing },
  };
  const opened = [];
  const asked = new Set();
  world.__turboModuleProxy = (name) => {
    if (missing.includes(name)) return null;
    if (!(name in natives) && !asked.has(name)) {
      asked.add(name);
      log("asked for", name);
    }
    return natives[name] ?? null;
  };
  world.nativeModuleProxy = new Proxy({}, { get: (_t, name) => (typeof name === "string" ? world.__turboModuleProxy(name) : undefined) });

  // Expo's native side.
  inside(`{
    class EventEmitter {
      addListener(name, run) { (this.__on ??= new Map()); if (!this.__on.has(name)) this.__on.set(name, new Set()); this.__on.get(name).add(run); return { remove: () => this.removeListener(name, run) }; }
      removeListener(name, run) { this.__on?.get(name)?.delete(run); }
      removeAllListeners(name) { this.__on?.get(name)?.clear(); }
      emit(name, ...args) { for (const run of [...(this.__on?.get(name) ?? [])]) run(...args); }
      listenerCount(name) { return this.__on?.get(name)?.size ?? 0; }
    }
    class NativeModule extends EventEmitter {}
    class SharedObject extends EventEmitter { release() {} }
    class SharedRef extends SharedObject {}
    globalThis.expo = { EventEmitter, NativeModule, SharedObject, SharedRef, modules: {}, uuidv4: () => "0", uuidv5: () => "0", getViewConfig: () => null, reloadAppAsync: async () => {}, expoModulesCoreVersion: { version: "58.0.0", major: 58, minor: 0, patch: 0 } };
  }`);
  const played = [];
  world.__played = (what) => played.push([clock, what]);
  world.__felt = (what) => felt.push([clock, what]);
  world.__kept = new Map();
  inside(`{
    const { SharedObject, NativeModule, modules } = globalThis.expo;
    const module = (name, parts) => { if (${JSON.stringify(missing)}.includes(name)) return; modules[name] = Object.assign(new NativeModule(), parts); };
    module("ExpoHaptics", { impactAsync: async (s) => __felt("impact " + s), notificationAsync: async (s) => __felt("notification " + s), selectionAsync: async () => __felt("selection") });
    class AudioPlayer extends SharedObject {
      constructor(source) { super(); this.source = source; this.playing = false; this.volume = 1; this.loop = false; this.muted = false; this.currentTime = 0; this.duration = 1; this.isLoaded = true; this.id = String(Math.random()); }
      play() { this.playing = true; __played(["play", this.source, this.volume]); }
      pause() { this.playing = false; __played(["pause", this.source]); }
      seekTo(at) { this.currentTime = at; return Promise.resolve(); }
      replace(source) { this.source = source; }
      remove() { __played(["remove", this.source]); }
      setPlaybackRate() {}
      setActiveForLockScreen() {}
    }
    module("ExpoAudio", { AudioPlayer, AudioRecorder: class extends SharedObject {}, AudioPlaylist: class extends SharedObject {}, setAudioModeAsync: async () => {}, setIsAudioActiveAsync: async () => {}, requestRecordingPermissionsAsync: async () => ({}), getRecordingPermissionsAsync: async () => ({}) });
    module("ExpoAsset", { downloadAsync: async (url) => url });
    module("ExpoFontLoader", { loadAsync: async () => {}, getLoadedFonts: () => [], unloadAllAsync: async () => {}, unloadAsync: async () => {} });
    module("ExpoSecureStore", { getValueWithKeyAsync: async (k) => __kept.get(k) ?? null, setValueWithKeyAsync: async (v, k) => void __kept.set(k, v), deleteValueWithKeyAsync: async (k) => void __kept.delete(k), getValueWithKeySync: (k) => __kept.get(k) ?? null, setValueWithKeySync: (v, k) => void __kept.set(k, v), AFTER_FIRST_UNLOCK: 0, ALWAYS: 1, WHEN_UNLOCKED: 5 });
    module("ExpoKeepAwake", { activate: async () => true, deactivate: async () => true });
    module("ExpoWebBrowser", { openBrowserAsync: async () => ({ type: "opened" }) });
    module("ExpoStatusBar", {});
    module("ExponentConstants", { manifest: "{}", statusBarHeight: ${room.top} });
    class File extends SharedObject { constructor(...p) { super(); this.uri = p.join("/"); } validatePath() {} get exists() { return false; } textSync() { return ""; } text() { return Promise.resolve(""); } write() {} create() {} delete() {} }
    class Directory extends SharedObject { constructor(...p) { super(); this.uri = p.join("/"); } validatePath() {} get exists() { return true; } create() {} list() { return []; } }
    module("FileSystem", { FileSystemFile: File, FileSystemDirectory: Directory, FileSystemUploadTask: class extends SharedObject {}, FileSystemDownloadTask: class extends SharedObject {}, documentDirectory: "file:///doc/", cacheDirectory: "file:///cache/", bundleDirectory: "file:///app/", totalDiskSpace: 1e11, availableDiskSpace: 1e10, info: () => ({}) });
    module("ExpoFetchModule", { NativeRequest: class extends SharedObject { start() { return Promise.reject(new Error("no network here")); } cancel() {} }, NativeResponse: class extends SharedObject {} });
  }`);

  const phone = {
    width,
    height,
    wait,
    said,
    shared,
    felt,
    played,
    announced,
    opened,
    storage,
    finger,
    world,
    at,
    nodes,
    running,
    parts,
    pictures: false,
    boxOf,
    seen,
    textOf,
    measured,
    live,
    scrolled,
    textSize: text,
    isText,
    painted,
    scrollTo,
    get root() {
      return root;
    },
    get clock() {
      return clock;
    },
    get commits() {
      return commits;
    },
    get crashed() {
      return crashed;
    },
    /** Every view, in the order they're in the tree. */
    all: () => {
      const out = [];
      const go = (n) => {
        out.push(n);
        if (!isText(n)) n.kids.forEach(go);
      };
      if (root) root.kids.forEach(go);
      return out;
    },
    /** Types into whatever field is being written in. */
    type: (words) => {
      const n = nodes.get(focused);
      if (!n) return false;
      count++;
      typed.set(n.tag, words);
      tell(n, "topChange", { text: words, eventCount: count, target: n.tag });
      return true;
    },
    submit: () => {
      const n = nodes.get(focused);
      if (!n) return;
      tell(n, "topSubmitEditing", { text: typed.get(n.tag) ?? "", eventCount: count });
      if (n.props.submitBehavior !== "submit" && n.props.blurOnSubmit !== false) command(n, "blur", []);
    },
    get focused() {
      return focused && nodes.get(focused);
    },
    typed,
    tell,
    /** Sets the app going. */
    start: async (name = "main", props = {}) => {
      new vm.Script(readFileSync(bundle, "utf8"), { filename: "app.js" }).runInContext(world);
      await drain();
      const run = world.RN$AppRegistry ?? callables.AppRegistry?.();
      run.runApplication(name, { rootTag: 1, initialProps: props, fabric: true, concurrentRoot: true }, 1);
      await wait(0);
    },
  };
  let count = 0;
  return phone;
}
