/**
 * Format-only mapping helpers for the runners.
 *
 * A runner may change only the format of what the provider returns: string to number,
 * relative to absolute URL, HTML entities, and the provider's stock values to our enum.
 * It must not correct values. A field the provider does not return is null.
 */
import { decodeHTML } from "entities";
import type { Availability } from "../schema.ts";

/**
 * Number from a price as the provider gives it: a number is kept as it is; a string such as
 * "589.99", "589,99", "1.299,99", "1 299,99" or "€589,99" is read as a number.
 * Returns null for null, undefined, an empty string or text with no digits.
 */
export function parseAmount(raw: unknown): number | null {
  if (typeof raw === "number") return raw;
  if (typeof raw !== "string") return null;
  let s = raw.replace(/[^\d.,-]/g, "");
  if (!/\d/.test(s)) return null;

  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) {
    // Both separators: the last one is the decimal separator.
    const decimal = lastComma > lastDot ? "," : ".";
    const thousands = decimal === "," ? "." : ",";
    s = s.split(thousands).join("").replace(decimal, ".");
  } else if (lastComma >= 0) {
    // Only commas: a decimal comma has 1 or 2 digits after it ("589,99"); else thousands ("1,299").
    s = /,\d{1,2}$/.test(s) && s.indexOf(",") === lastComma ? s.replace(",", ".") : s.split(",").join("");
  } else if (lastDot >= 0 && s.indexOf(".") !== lastDot) {
    // Several dots: thousands separators ("1.299.000").
    s = s.split(".").join("");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Absolute URL, resolved against the page URL. Text that is not a URL is returned as it is. */
export function absoluteUrl(raw: unknown, base: string): string | null {
  if (typeof raw !== "string" || raw.trim() === "") return null;
  try {
    return new URL(raw.trim(), base).href;
  } catch {
    return raw;
  }
}

/** Text with HTML entities decoded and whitespace collapsed. null for anything that is not a string. */
export function decodeText(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  return decodeHTML(raw).replace(/\s+/g, " ").trim();
}

/** A string, or null when the provider did not give one. */
export function stringOrNull(raw: unknown): string | null {
  return typeof raw === "string" ? raw : null;
}

const STOCK_VALUES: Record<string, Availability> = {
  instock: "in_stock",
  outofstock: "out_of_stock",
  backorder: "backorder",
  onbackorder: "backorder",
};

/**
 * Our availability enum from a provider's stock value: "in_stock", "InStock",
 * "https://schema.org/InStock", "instock" (WooCommerce class), "onbackorder", ...
 * null when there is no value. A value we do not know is returned as it is, so the
 * product fails validation and shows up in `invalid` instead of being guessed.
 */
export function toAvailability(raw: unknown): Availability | string | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw !== "string") return String(raw);
  const key = raw
    .replace(/^https?:\/\/schema\.org\//i, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
  return STOCK_VALUES[key] ?? raw;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  "€": "EUR",
  $: "USD",
  "£": "GBP",
};

/** ISO 4217 code from a currency symbol as the page shows it ("€" or "&euro;"). null when unknown. */
export function currencyFromSymbol(raw: string | null): string | null {
  if (raw === null) return null;
  const symbol = decodeHTML(raw).trim();
  if (/^[A-Z]{3}$/.test(symbol)) return symbol;
  return CURRENCY_SYMBOLS[symbol] ?? null;
}

/** The first characters of a response body, for error messages. */
export function snippet(text: string, max = 300): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max)}...` : flat;
}

/** JSON.parse that returns the text itself when it is not JSON. */
export function parseJsonOrText(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Timeout for one provider call. */
export const REQUEST_TIMEOUT_MS = 120_000;
