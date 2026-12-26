/**
 * Bundles Troolies (docs/troolies.md) exactly as an iPhone gets it, for the stand-in iPhone beside this:
 *
 *   npm install --no-save yoga-layout@3 fontkit@3               (once, in the main folder)
 *   node scripts/troolies/phone/bundle.mjs <folder> [--release]
 *   node scripts/troolies/robot.mjs <folder> --iphone         (and any of the robot's own options)
 *
 * It writes iphone.js there, in about half a minute. `--release` leaves out React Native's own warnings,
 * as the app from TestFlight does.
 */
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const app = resolve(here, "../../../mobile");
const folder = process.argv[2];
if (!folder || folder.startsWith("--")) {
  console.error("Say where to put it: node scripts/troolies/phone/bundle.mjs <folder>");
  process.exit(1);
}
const out = join(resolve(folder), "iphone.js");
mkdirSync(resolve(folder), { recursive: true });
execFileSync(process.execPath, [join(app, "node_modules/expo/bin/cli"), "export:embed", "--entry-file", join(here, "entry.jsx"), "--platform", "ios", "--dev", String(!process.argv.includes("--release")), "--minify", "false", "--bundle-output", out], {
  cwd: app,
  stdio: ["ignore", "ignore", "inherit"],
  env: { ...process.env, EXPO_OVERRIDE_METRO_CONFIG: join(here, "metro.config.js"), EXPO_NO_TELEMETRY: "1", EXPO_OFFLINE: "1" },
});
// (And the stories as they are now, for the robot to know the answers by.)
for (const file of ["deck", "posts"]) cpSync(join(app, `src/lib/troolies/${file}.json`), join(resolve(folder), `stories/${file}.json`));
console.log(`The iPhone's bundle is in ${out} (${(statSync(out).size / 1024 / 1024).toFixed(1)} MB).`);
