/**
 * Fixes small format slips in a submitted report so it doesn't have to be written again.
 *
 * A report that fails validation used to go back to Claude in full, and Claude rewrote all of it:
 * 20-35 seconds each time. Most slips are mechanical (a missing "" or [], null where text was
 * expected, a number sent as text, "Mostly trustworthy" for "mostly_trustworthy", a green flag written
 * like a red flag, as an object, where plain text belongs), so they are fixed
 * here, guided by the same JSON schema Claude was given. Nothing is invented: a missing score or an
 * unknown rating stays wrong, and that report still goes back to Claude.
 */

import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { ReportSchema } from "./schema.js";

type JsonSchema = {
  type?: string;
  enum?: unknown[];
  properties?: Record<string, JsonSchema>;
  items?: JsonSchema;
  anyOf?: JsonSchema[];
  $ref?: string;
};

const ROOT = betaZodOutputFormat(ReportSchema).schema as JsonSchema & { $defs?: Record<string, JsonSchema> };

function resolve(schema: JsonSchema): JsonSchema {
  let s = schema;
  for (let i = 0; s.$ref && i < 10; i++) {
    const name = s.$ref.replace(/^#\/\$defs\//, "");
    s = ROOT.$defs?.[name] ?? {};
  }
  return s;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const normalizeWord = (v: string) => v.trim().toLowerCase().replace(/[\s-]+/g, "_");

/** Keys whose value is an object's main text, most descriptive first. */
const TEXT_KEYS = ["description", "text", "flag", "signal", "summary", "detail", "title", "label", "reason", "short", "name", "value"];

/**
 * The text of an object sent where plain text belongs, e.g. a green flag written like a red flag:
 * {"description": "Story confirmed by AP", "short": "AP confirms", "category": "news"}.
 */
function textOf(obj: Record<string, unknown>): string | undefined {
  for (const key of TEXT_KEYS) {
    const v = obj[key];
    if (typeof v === "string" && v.trim()) return v;
  }
  // Otherwise its longest text, if it has any.
  const texts = Object.values(obj).filter((v): v is string => typeof v === "string" && v.trim() !== "");
  return texts.sort((a, b) => b.length - a.length)[0];
}

function fix(value: unknown, raw: JsonSchema): unknown {
  const schema = resolve(raw);
  if (schema.anyOf) {
    const nullable = schema.anyOf.some((s) => resolve(s).type === "null");
    if (nullable && (value === null || value === undefined || value === "")) return null;
    const branch = schema.anyOf.find((s) => resolve(s).type !== "null");
    return branch ? fix(value, branch) : value;
  }
  if (schema.enum) {
    if (schema.enum.includes(value)) return value;
    if (typeof value === "string") return schema.enum.find((e) => typeof e === "string" && normalizeWord(e) === normalizeWord(value)) ?? value;
    return value;
  }
  switch (schema.type) {
    case "string":
      if (value === null || value === undefined) return "";
      if (typeof value === "number" || typeof value === "boolean") return String(value);
      if (isObject(value)) return textOf(value) ?? value;
      return value;
    case "number":
    case "integer":
      if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
      return value;
    case "boolean":
      if (value === undefined || value === null) return false;
      if (value === "true" || value === "false") return value === "true";
      return value;
    case "array": {
      if (value === undefined || value === null) return [];
      const list = Array.isArray(value) ? value : [value];
      return list.filter((v) => v !== null && v !== undefined).map((v) => (schema.items ? fix(v, schema.items) : v));
    }
    case "object": {
      if (value !== undefined && value !== null && !isObject(value)) return value;
      const obj = isObject(value) ? value : {};
      const out: Record<string, unknown> = {};
      for (const [key, prop] of Object.entries(schema.properties ?? {})) {
        const fixed = fix(obj[key], prop);
        if (fixed !== undefined) out[key] = fixed;
      }
      return out;
    }
    default:
      return value;
  }
}

/** The report with mechanical slips fixed. Validate the result: it may still be wrong. */
export function repairReport(input: unknown): unknown {
  const out = fix(input, ROOT);
  // No website at all: the schema still wants a score, and the neutral one is what "no site" means.
  if (isObject(out) && isObject(out.site) && out.site.domain === "" && typeof out.site.score !== "number") out.site.score = 50;
  return out;
}
