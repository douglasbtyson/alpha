import { useColorScheme } from "react-native";
import type { Tone } from "./labels";

/** The same palette as the web app (public/styles.css), light and dark. */
const light = {
  isDark: false,
  bg: "#f6f7f9",
  surface: "#ffffff",
  surface2: "#f1f3f6",
  border: "#e2e6ec",
  borderStrong: "#cdd3dc",
  text: "#121826",
  text2: "#4a5568",
  text3: "#6b7686",
  accent: "#0f766e",
  accentSoft: "#e3f4f1",
  onAccent: "#ffffff",
  /**
   * Light blue: links to sources (the small site labels and the Sources list) and the "…" that opens
   * a cut part of the briefing (the owner asked for this in December 2026). Light mode uses a deeper
   * shade so it stays readable on white glass.
   */
  link: "#0284c7",
  /** Extra branch colors for the evidence tree's information branches (sources, related checks). */
  // blue and violet also color the path just traveled on the tree: violet where you were, blue where you are.
  // yellow is the back and forward arrows at the bottom of the screen.
  // orange is the ✕ that cancels a review in progress on HQ, and its "Cancel Review?" popup (the owner asked for orange in December 2026).
  // green is HQ's own sphere, between the blue one for Posts and the purple one for Products (the owner asked for these in December 2026).
  hue: { sky: "#0369a1", violet: "#6d28d9", rose: "#be185d", blue: "#2563eb", yellow: "#eab308", orange: "#ea580c", green: "#16a34a" },
  tone: { good: "#15803d", ok: "#4d7c0f", caution: "#b45309", warn: "#c2410c", bad: "#b91c1c", neutral: "#64748b" } as Record<Tone, string>,
  toneSoft: { good: "#e6f4ea", ok: "#eef6e1", caution: "#fdf3e2", warn: "#fdece3", bad: "#fde8e8", neutral: "#eef1f5" } as Record<Tone, string>,
  /**
   * HQ's rows by kind (the owner asked for this in December 2026): product reviews light purple,
   * post reviews light blue, at twice the opacity they first had (the owner asked for this in
   * December 2026; once over white, #f4f0ff and #ebf6fd). A review with nothing to verify keeps the
   * plain surface.
   */
  kind: {
    products: { bg: "#e9e1ff", border: "#b399f7" },
    posts: { bg: "#d7edfb", border: "#73c1ef" },
  },
  /**
   * HQ's green (the owner asked in December 2026 to make HQ green, and every screen that opens from
   * it a softer shade of green): `bg` and `border` tint the Trending feed's slabs, as `kind` tints
   * the reviews' rows; `soft` and `softBorder` are for a story's screen, opened from one.
   */
  hq: { bg: "#c9f0d6", border: "#58c283", soft: "#e9f7ee", softBorder: "#a3d9b8" },
  /** The see-through panes the 3D tree's text sits on (see glass.ts). */
  glass: {
    isDark: false,
    tint: "#ffffff",
    fill: 0.5,
    sheen: "linear-gradient(170deg, rgba(255, 255, 255, 0.85) 0px, rgba(255, 255, 255, 0.3) 28px, rgba(255, 255, 255, 0) 60px)",
    rim: "rgba(255, 255, 255, 0.95)",
    shadow: "rgba(15, 23, 42, 0.12)",
  },
};

const dark: typeof light = {
  isDark: true,
  bg: "#0d1117",
  surface: "#151b23",
  surface2: "#1c232d",
  border: "#262f3b",
  borderStrong: "#354152",
  text: "#e8ecf2",
  text2: "#b3bdcb",
  text3: "#8a96a8",
  accent: "#2dd4bf",
  accentSoft: "#10312e",
  onAccent: "#04201d",
  link: "#7dd3fc",
  hue: { sky: "#38bdf8", violet: "#a78bfa", rose: "#f472b6", blue: "#60a5fa", yellow: "#facc15", orange: "#fb923c", green: "#4ade80" },
  tone: { good: "#4ade80", ok: "#a3d65c", caution: "#fbbf24", warn: "#fb923c", bad: "#f87171", neutral: "#94a3b8" },
  toneSoft: { good: "#0f2d1b", ok: "#1e2b10", caution: "#33260b", warn: "#36190b", bad: "#3a1414", neutral: "#1f2732" },
  // Twice the opacity they first had (#1f1a33 and #10222f over the surface).
  kind: {
    products: { bg: "#291943", border: "#6143a3" },
    posts: { bg: "#0b293b", border: "#29698d" },
  },
  hq: { bg: "#0c3a22", border: "#2f9a5c", soft: "#1c3529", softBorder: "#5c9c7b" },
  glass: {
    isDark: true,
    tint: "#121a25",
    fill: 0.38,
    sheen: "linear-gradient(170deg, rgba(255, 255, 255, 0.13) 0px, rgba(255, 255, 255, 0.04) 28px, rgba(255, 255, 255, 0) 60px)",
    rim: "rgba(255, 255, 255, 0.25)",
    shadow: "rgba(0, 0, 0, 0.45)",
  },
};

export type Colors = typeof light;

/** The dark palette whatever the iPhone is set to, for Troolies (docs/troolies.md): deep space is always at night. */
export const nightColors: Colors = dark;

export function useColors(): Colors {
  return useColorScheme() === "dark" ? dark : light;
}
