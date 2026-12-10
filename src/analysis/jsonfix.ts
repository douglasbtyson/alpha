/**
 * Fixes the slips Claude sometimes makes when it writes a long report as JSON, so a report that
 * is otherwise fine isn't thrown away and written again.
 *
 * The report streams in as Claude writes it (fine-grained tool streaming, so the briefing fills in
 * live), and in that mode the API passes Claude's JSON through without checking it. Now and then it
 * has a slip that makes the whole report unreadable: a quote inside a text left unescaped (`says
 * "free" iPhones`), an escape JSON doesn't have (`\'`, `\-`), a raw line break or tab inside a text,
 * or a comma just before a closing bracket. Each is fixed here, and anything after the report's
 * closing brace is dropped. Nothing else is changed, and a report that reads as it is never comes
 * here. It is a best effort: the result can still fail to parse, and then Claude is asked again.
 */

/** Escapes JSON keeps as they are (`\uXXXX` is handled on its own). */
const ESCAPES = new Set(['"', "\\", "/", "b", "f", "n", "r", "t"]);
const HEX4 = /^[0-9a-fA-F]{4}$/;
const LETTER_OR_DIGIT = /[A-Za-z0-9]/;
const SPACE = /\s/;

/** A control character as JSON writes it inside a string. */
function escapeControl(ch: string): string {
  switch (ch) {
    case "\n":
      return "\\n";
    case "\r":
      return "\\r";
    case "\t":
      return "\\t";
    case "\b":
      return "\\b";
    case "\f":
      return "\\f";
    default:
      return `\\u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`;
  }
}

/**
 * `text` with those slips fixed, or null when it doesn't start with an object. The result is not
 * guaranteed to parse.
 */
export function repairJsonText(text: string): string | null {
  const n = text.length;
  let i = text.search(/\S/);
  if (i < 0 || text[i] !== "{") return null;

  const stack: Array<"object" | "array"> = [];
  // Outside a string: whether a key comes next (just after `{`, or after a comma in an object).
  let keyNext = false;
  let out = "";

  const skipSpace = (j: number): number => {
    while (j < n && SPACE.test(text[j]!)) j++;
    return j;
  };
  /** Where the string whose opening quote is at `j` ends when read strictly (its first unescaped quote), or -1. */
  const strictEnd = (j: number): number => {
    for (let k = j + 1; k < n; k++) {
      if (text[k] === "\\") k++;
      else if (text[k] === '"') return k;
    }
    return -1;
  };
  /**
   * Whether the quote at `q`, inside a value, ends it. It's taken for a quote inside the text that
   * Claude didn't escape only when plain text follows it: a word, a number or punctuation (`"free"
   * iPhones`, `"10" best`, `"yes".`), or a comma and then a word (`said "no", then left`) or a string
   * with no colon after it, which can't be the next key (`labels "new", "used" appear`). Whenever
   * what follows could be JSON, the quote ends the value, so a report that still doesn't read is asked
   * for again rather than guessed at.
   */
  const endsValue = (q: number): boolean => {
    const k = skipSpace(q + 1);
    if (k >= n) return true;
    const c = text[k]!;
    if (c === "}" || c === "]" || c === ":") return true;
    if (c !== ",") return false;
    const m = skipSpace(k + 1);
    if (m >= n) return true;
    const d = text[m]!;
    if (d === '"') {
      if (stack.at(-1) !== "object") return true;
      const e = strictEnd(m);
      return e < 0 || text[skipSpace(e + 1)] === ":";
    }
    if (/^(true|false|null)\b/.test(text.slice(m, m + 6))) return true;
    return !/\p{L}/u.test(d);
  };

  while (i < n) {
    const ch = text[i]!;
    if (ch === '"') {
      const isKey = keyNext && stack.at(-1) === "object";
      out += '"';
      i++;
      for (;;) {
        if (i >= n) return out; // cut off inside a string: nothing more to fix
        const c = text[i]!;
        if (c === "\\") {
          const next = text[i + 1];
          if (next === undefined) {
            out += "\\\\";
            i++;
          } else if (ESCAPES.has(next)) {
            out += c + next;
            i += 2;
          } else if (next === "u") {
            const hex = text.slice(i + 2, i + 6);
            out += HEX4.test(hex) ? `\\u${hex}` : "\\\\u";
            i += HEX4.test(hex) ? 6 : 2;
          } else if (LETTER_OR_DIGIT.test(next)) {
            // A backslash meant as itself, as in C:\Users.
            out += `\\\\${next}`;
            i += 2;
          } else {
            // \' \- \* and the like: just the character (a line break after it is escaped next).
            i++;
          }
          continue;
        }
        if (c === '"') {
          i++;
          if (isKey || endsValue(i - 1)) {
            out += '"';
            break;
          }
          out += '\\"';
          continue;
        }
        out += c < " " ? escapeControl(c) : c;
        i++;
      }
      keyNext = false;
      continue;
    }
    if (ch === "{" || ch === "[") {
      stack.push(ch === "{" ? "object" : "array");
      keyNext = ch === "{";
      out += ch;
      i++;
      continue;
    }
    if (ch === "}" || ch === "]") {
      stack.pop();
      keyNext = false;
      out += ch;
      i++;
      // The report's own closing brace: whatever follows it isn't part of it.
      if (stack.length === 0) return out;
      continue;
    }
    if (ch === ",") {
      const k = skipSpace(i + 1);
      i++;
      // A comma just before a closing bracket.
      if (text[k] === "}" || text[k] === "]") continue;
      keyNext = stack.at(-1) === "object";
      out += ",";
      continue;
    }
    if (ch === ":") keyNext = false;
    out += ch;
    i++;
  }
  return out;
}
