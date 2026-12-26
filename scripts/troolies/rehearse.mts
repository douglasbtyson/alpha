/**
 * Rehearses the weekly look-up of Troolies' stories (src/analysis/troolies.ts) where there's no Claude
 * key: it writes down exactly what each of the three looks would be asked, for a small Claude to answer
 * in a file, and puts the answers through the server's own checks.
 *
 *   npx tsx scripts/troolies/rehearse.mts <folder> [--boss]
 *
 * `<folder>/pages.md` stands in for the web: a dozen or so pages written up like news stories, each with
 * its address on a line of its own ("URL: https://…"). Run it, have somebody answer the file it names
 * (with pages.md as all they can search or open), and run it again; it goes on from there:
 *
 *   look1.md, for the one who writes the rounds           answered in look1.json
 *   look2.md, for the one who isn't told what's true      answered in look2.json
 *   look3.md, for the one who reads the pages             answered in look3.json
 *
 * It's for tuning the prompts. What comes out never goes into the game: nobody has looked it up.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { agreedWeek, asPlayed, borneOut, checkParams, cleanWeek, proofParams, statementsOf, toldLines, weekParams, type Week } from "../../src/analysis/troolies.js";
import { loadConfig } from "../../src/config.js";

const folder = process.argv[2];
if (!folder || !existsSync(join(folder, "pages.md"))) {
  console.error("Say where the pages are: npx tsx scripts/troolies/rehearse.mts <folder with pages.md>");
  process.exit(1);
}
const boss = process.argv.includes("--boss");
const file = (name: string) => join(folder, name);
const answer = (n: number): unknown => (existsSync(file(`look${n}.json`)) ? JSON.parse(readFileSync(file(`look${n}.json`), "utf8")) : null);

const now = new Date();
const day = now.toISOString().slice(0, 10);
const config = loadConfig();
const pages = new Set([...readFileSync(file("pages.md"), "utf8").matchAll(/^URL: (\S+)/gm)].map((m) => m[1]!));

/** What a look is asked, word for word: its instructions, the message, and the tool it answers with (the last one it's given). */
function ask(n: number, params: ReturnType<typeof weekParams>) {
  const tool = params.tools!.at(-1) as { name: string; description: string; input_schema: unknown };
  const system = typeof params.system === "string" ? params.system : params.system!.map((s) => s.text).join("\n\n");
  writeFileSync(file(`look${n}.md`), `# SYSTEM PROMPT\n\n${system}\n\n# USER MESSAGE\n\n${params.messages[0]!.content as string}\n\n# THE TOOL TO CALL: ${tool.name}\n\n${tool.description}\n\nIts input schema:\n\n${JSON.stringify(tool.input_schema, null, 1)}\n`);
  console.log(`\nNext: answer ${file(`look${n}.md`)} in ${file(`look${n}.json`)}, as the tool's input, and run this again.`);
}

function show(title: string, week: Week, dropped: readonly string[] = []) {
  console.log(`\n${title}: ${week.claims.length} statements, ${week.trios.length} trios, ${week.bosses.length} Big Ones`);
  for (const line of dropped) console.log(`  left out: ${line}`);
}

function told(week: Week) {
  for (const c of week.claims) console.log(`\n${c.emoji} ${c.props?.join("") ?? ""} ${c.troo ? "TROO" : "LIE "} ${c.say}\n   ${c.punch}\n   ${c.story}`);
  for (const t of week.trios) console.log(`\n${t.emoji} ${t.props?.join("") ?? ""} ${t.title}${t.setup ? ` (${t.setup})` : ""}\n${t.says.map((s) => `   ${s.lie ? "LIE " : "troo"} ${s.text}${s.note ? ` (${s.note})` : ""}`).join("\n")}\n   ${t.punch}\n   ${t.story}`);
  for (const b of week.bosses) console.log(`\n${b.emoji} ${b.props?.join("") ?? ""} THE BIG ONE: ${b.title}\n   ${b.intro}\n${b.steps.map((q) => `   ${q.ask} ${q.options[q.right]} (Not: ${q.options.filter((_, i) => i !== q.right).join(", or: ")})\n      ${q.because}`).join("\n")}\n   ${b.punch}\n   ${b.story}`);
}

const [first, second, third] = [answer(1), answer(2), answer(3)];
if (!first) ask(1, weekParams(config, now, [], boss));
else {
  const written = cleanWeek(first, { has: (url: string) => pages.has(url) }, day);
  const raw = first as { claims?: unknown[]; trios?: unknown[]; big_one?: unknown };
  show(`Written ${raw.claims?.length ?? 0}, ${raw.trios?.length ?? 0} and ${raw.big_one ? 1 : 0}; fit for the game`, written);
  const statements = statementsOf(written);
  if (!second) {
    told(written);
    ask(2, checkParams(config, statements, now));
  } else {
    const agreed = agreedWeek(written, statements, second);
    show("Agreed on by the second look", agreed.week, agreed.dropped);
    const lines = toldLines(agreed.week);
    if (!third) ask(3, proofParams(config, lines, now));
    else {
      const left = borneOut(agreed.week, lines, third);
      show("Borne out by their pages", left.week, left.dropped);
      told(asPlayed(left.week));
    }
  }
}
