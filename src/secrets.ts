/**
 * Removes credentials from data before it is saved or logged.
 *
 * 1. By name: Authorization and Proxy-Authorization headers are stripped from
 *    - object keys ({ Authorization: "..." }, any case),
 *    - { name, value } lists (Zyte customHttpRequestHeaders / httpResponseHeaders),
 *    - [name, value] tuples and Headers objects,
 *    - text such as "Authorization: Basic ..." (HTTP dumps, curl -v, error messages).
 * 2. By value (fallback): every key value from .env that is left is replaced, also in
 *    its Base64 forms (`key`, `key:` for Basic auth with the key as user name, `:key`)
 *    and its URL-encoded form.
 */
import { keyValues } from "./env.ts";

const AUTH_HEADER_NAMES = new Set(["authorization", "proxy-authorization"]);
const STRIPPED = "[STRIPPED]";

/** "Authorization: Basic abc", "authorization=Bearer abc", "\"Authorization\": \"Basic abc\"" */
const AUTH_HEADER_IN_TEXT =
  /((?:proxy-)?authorization(?:\\?["'])?\s*[:=]\s*(?:\\?["'])?)(basic|bearer|token|digest)\s+[^\s"'\\,;]+/gi;

function isAuthHeaderName(name: string): boolean {
  return AUTH_HEADER_NAMES.has(name.trim().toLowerCase());
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** [name, value] tuple or { name, value } entry for an auth header. */
function isAuthHeaderEntry(item: unknown): boolean {
  if (Array.isArray(item)) {
    return item.length === 2 && typeof item[0] === "string" && isAuthHeaderName(item[0]);
  }
  if (isPlainObject(item)) {
    return typeof item.name === "string" && "value" in item && isAuthHeaderName(item.name);
  }
  return false;
}

function secretForms(keys: readonly string[]): string[] {
  const forms = new Set<string>();
  for (const key of keys) {
    if (key.length < 8) continue;
    forms.add(key);
    forms.add(encodeURIComponent(key));
    for (const s of [key, `${key}:`, `:${key}`]) forms.add(Buffer.from(s).toString("base64"));
  }
  // Longest first, so a longer form is not broken up by a shorter one.
  return [...forms].sort((a, b) => b.length - a.length);
}

/** Text: strips auth header values by name, then replaces key values. */
export function redactText(text: string, keys: readonly string[] = keyValues()): string {
  let out = text.replace(AUTH_HEADER_IN_TEXT, (_m, prefix: string, scheme: string) => `${prefix}${scheme} ${STRIPPED}`);
  for (const form of secretForms(keys)) out = out.replaceAll(form, STRIPPED);
  return out;
}

/**
 * Returns a deep copy of value without auth headers and key values.
 * Plain objects, arrays and Headers are walked; other objects are returned as they are,
 * so also run redactText() on the final serialised output.
 */
export function sanitize(value: unknown, keys: readonly string[] = keyValues()): unknown {
  if (typeof value === "string") return redactText(value, keys);
  if (Array.isArray(value)) {
    return value.filter((item) => !isAuthHeaderEntry(item)).map((item) => sanitize(item, keys));
  }
  if (value instanceof Headers) return sanitize(Object.fromEntries(value), keys);
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [name, item] of Object.entries(value)) {
      if (!isAuthHeaderName(name)) out[redactText(name, keys)] = sanitize(item, keys);
    }
    return out;
  }
  return value;
}

/** JSON for files: sanitised, then the serialised text redacted again. */
export function safeJson(value: unknown): string {
  const keys = keyValues();
  return redactText(JSON.stringify(sanitize(value, keys), null, 2), keys);
}

function safeArgs(args: unknown[]): unknown[] {
  const keys = keyValues();
  return args.map((a) => (a instanceof Error ? redactText(a.stack ?? String(a), keys) : sanitize(a, keys)));
}

/** console.log for anything that can hold provider data. */
export function safeLog(...args: unknown[]): void {
  console.log(...safeArgs(args));
}

/** console.error for anything that can hold provider data. */
export function safeError(...args: unknown[]): void {
  console.error(...safeArgs(args));
}
