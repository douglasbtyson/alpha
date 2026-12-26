/** Draws what the stand-in iPhone shows: every view exactly where Yoga put it, with what the native side was given (colors, gradients, shadows, transforms as they are at that moment). */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");
const ORBITRON = readFileSync(new URL("../../../mobile/node_modules/@expo-google-fonts/orbitron/700Bold/Orbitron_700Bold.ttf", import.meta.url)).toString("base64");
let browser = null, page = null, size = "";

const rgba = (c) => (typeof c === "number" ? `rgba(${(c >>> 16) & 255},${(c >>> 8) & 255},${c & 255},${(((c >>> 24) & 255) / 255).toFixed(4)})` : typeof c === "string" ? c : "transparent");
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const px = (v) => (typeof v === "number" ? `${v}px` : v);
const SIDES = ["Top", "Right", "Bottom", "Left"];
const stops = (g) => g.colorStops.map((s) => `${rgba(s.color)}${s.position ? ` ${px(s.position)}` : ""}`).join(", ");
const gradient = (g) => {
  if (g.type === "linear-gradient") return `linear-gradient(${g.direction?.type === "angle" ? `${g.direction.value}deg` : (g.direction?.value ?? "180deg")}, ${stops(g)})`;
  if (g.type === "radial-gradient") {
    const at = Object.entries(g.position ?? {}).map(([k, v]) => `${k} ${px(v)}`).sort((a, b) => (/^(left|right)/.test(a) ? -1 : 1) - (/^(left|right)/.test(b) ? -1 : 1)).join(" ");
    const how = typeof g.size === "string" ? `${g.shape} ${g.size}` : g.shape === "circle" ? `circle ${px(g.size.x)}` : `ellipse ${px(g.size.x)} ${px(g.size.y)}`;
    return `radial-gradient(${how}${at ? ` at ${at}` : ""}, ${stops(g)})`;
  }
  return "none";
};

export async function draw(phone, path) {
  const now = `${phone.width}x${phone.height}`;
  if (!browser) browser = await chromium.launch();
  if (now !== size) {
    await page?.close();
    page = await browser.newPage({ viewport: { width: phone.width, height: phone.height }, deviceScaleFactor: 2 });
    size = now;
  }
  const out = [];
  const letters = (p, grow) => {
    const f = p.fontFamily ? `font-family:${p.fontFamily === "System" ? "'Liberation Sans'" : p.fontFamily};` : "";
    return `${f}${p.fontSize ? `font-size:${p.fontSize * grow}px;` : ""}${p.fontWeight ? `font-weight:${p.fontWeight};` : ""}${p.letterSpacing ? `letter-spacing:${p.letterSpacing * grow}px;` : ""}${p.lineHeight ? `line-height:${p.lineHeight * grow}px;` : ""}${p.color !== undefined ? `color:${rgba(p.color)};` : ""}${p.fontStyle ? `font-style:${p.fontStyle};` : ""}${p.textDecorationLine ? `text-decoration:${p.textDecorationLine};` : ""}${p.textTransform ? `text-transform:${p.textTransform};` : ""}${p.textShadowRadius ? `text-shadow:${p.textShadowOffset?.width ?? 0}px ${p.textShadowOffset?.height ?? 0}px ${p.textShadowRadius}px ${rgba(p.textShadowColor)};` : ""}`;
  };
  const runs = (n, grow) => n.kids.map((k) => (k.name === "RCTRawText" ? esc(String(k.props.text)) : `<span style="${letters(k.props, grow)}">${runs(k, grow)}</span>`)).join("");
  const go = (n, border) => {
    if (!n.shown || !n.frame) return;
    const p = n.props;
    const f = n.frame;
    const live = (k) => phone.live(n, k);
    const w = SIDES.map((s) => p[`border${s}Width`] ?? p.borderWidth ?? 0);
    const css = [`left:${f.x - border[3]}px;top:${f.y - border[0]}px;width:${f.width}px;height:${f.height}px`];
    const o = live("opacity");
    if (o !== undefined && o !== null) css.push(`opacity:${Math.max(0, Number(o))}`);
    const t = live("transform");
    if (t?.length) css.push(`transform:${t.map((x) => { const [k, v] = Object.entries(x)[0]; return /^translate/.test(k) ? `${k}(${px(v)})` : /^(rotate|skew)/.test(k) ? `${k}(${typeof v === "number" ? `${v}rad` : v})` : `${k}(${v})`; }).join(" ")}`);
    const z = live("zIndex");
    if (z) css.push(`z-index:${z}`);
    const bg = live("backgroundColor");
    if (bg !== undefined && bg !== null) css.push(`background-color:${rgba(bg)}`);
    if (p.backgroundImage?.length) css.push(`background-image:${p.backgroundImage.map(gradient).join(",")}`);
    if (p.boxShadow?.length) css.push(`box-shadow:${p.boxShadow.map((s) => `${s.inset ? "inset " : ""}${s.offsetX}px ${s.offsetY}px ${s.blurRadius ?? 0}px ${s.spreadDistance ?? 0}px ${rgba(s.color)}`).join(",")}`);
    if (w.some(Boolean)) css.push(`border-style:${p.borderStyle ?? "solid"};border-width:${w.map(px).join(" ")};border-color:${SIDES.map((s) => rgba(p[`border${s}Color`] ?? live("borderColor") ?? 0xff000000)).join(" ")}`);
    const r = live("borderRadius");
    const rs = ["TopLeft", "TopRight", "BottomRight", "BottomLeft"].map((c) => p[`border${c}Radius`] ?? r ?? 0);
    if (rs.some(Boolean)) css.push(`border-radius:${rs.map(px).join(" ")}`);
    if (p.overflow === "hidden" || p.overflow === "scroll") css.push("overflow:hidden");
    if (phone.isText(n)) {
      const m = phone.measured(n, f.width - ["Left", "Right"].reduce((s, k) => s + Number(p[`padding${k}`] ?? p.paddingHorizontal ?? p.padding ?? 0), 0));
      const own = p.allowFontScaling === false ? 1 : Math.min(phone.textSize ?? 1, p.maxFontSizeMultiplier > 0 ? p.maxFontSizeMultiplier : Infinity);
      const grow = own * m.scale;
      const pad = SIDES.map((s) => p[`padding${s}`] ?? p[/Top|Bottom/.test(s) ? "paddingVertical" : "paddingHorizontal"] ?? p.padding ?? 0);
      const lines = p.numberOfLines ? `display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:${p.numberOfLines};` : "";
      out.push(`<div style="${css.join(";")};"><div style="left:${pad[3]}px;top:${pad[0]}px;width:${f.width - pad[1] - pad[3] + 0.4}px;overflow:visible;white-space:${m.lines.length === 1 ? "pre" : "pre-wrap"};overflow-wrap:anywhere;font-size:${14 * grow}px;line-height:1.193;${letters(p, grow)}text-align:${p.textAlign ?? "left"};${lines}">${runs(n, grow)}</div></div>`);
      return;
    }
    if (n.name === "RCTImageView" && p.source?.[0]?.uri && p.tintColor === undefined) css.push(`background:#345`);
    if (/TextInput/.test(n.name)) {
      const words = phone.typed.get(n.tag) ?? p.text ?? "";
      out.push(`<div style="${css.join(";")};${letters(p, 1)}display:flex;align-items:center;justify-content:${p.textAlign === "center" ? "center" : "flex-start"};${words ? "" : `color:${rgba(p.placeholderTextColor ?? 0xff888888)}`}"><span>${esc(words || p.placeholder || "")}</span></div>`);
      return;
    }
    out.push(`<div style="${css.join(";")}">`);
    const s = n.name === "RCTScrollView" ? phone.scrolled(n) : null;
    if (s && (s.x || s.y)) out.push(`<div style="left:${-s.x}px;top:${-s.y}px;width:100%;height:100%">`);
    for (const k of n.kids) go(k, w);
    if (s && (s.x || s.y)) out.push("</div>");
    out.push("</div>");
  };
  for (const k of phone.root.kids) go(k, [0, 0, 0, 0]);
  await page.setContent(`<style>@font-face{font-family:Orbitron_700Bold;src:url(data:font/ttf;base64,${ORBITRON})}html,body{margin:0;background:#000;overflow:hidden;width:100%;height:100%;font-family:"Liberation Sans"}div{position:absolute;box-sizing:border-box}</style>${out.join("")}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path });
}
export const done = () => browser?.close();
