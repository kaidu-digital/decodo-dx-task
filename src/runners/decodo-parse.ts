/**
 * Our own parser for WooCommerce product cards on a category listing page.
 *
 * Decodo's /scrape returns the page HTML; it has no structured extraction for sites outside
 * its target templates. So the Decodo runner parses the cards here, and Decodo's accuracy in
 * this comparison measures this parser, not Decodo.
 *
 * It uses only what a listing card shows:
 * - title: text of the .woocommerce-loop-product__title element
 * - url: href of a.woocommerce-LoopProduct-link (else the first link in the card)
 * - price: the <ins> amount when on sale, else the first amount (the bottom of a range)
 * - currency: from the price's currency symbol
 * - availability: the card's instock / outofstock / onbackorder class
 *
 * No DOM library: a small tag scanner that is enough for the WooCommerce card markup.
 */
import { decodeHTML } from "entities";
import { absoluteUrl, currencyFromSymbol, parseAmount, toAvailability } from "./mapping.ts";

export interface CardProduct {
  title: string | null;
  price: number | null;
  currency: string | null;
  availability: string | null;
  url: string | null;
}

interface Element {
  tag: string;
  classes: string[];
  /** Start tag. */
  open: string;
  /** Content between the start tag and the end tag. */
  inner: string;
  /** Start tag, content and end tag. */
  outer: string;
}

const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);

/** All elements whose start tag matches `select`, in document order (nested matches included). */
function elements(html: string, select: (tag: string, classes: string[]) => boolean): Element[] {
  const found: Element[] = [];
  for (const m of html.matchAll(/<([a-z][a-z0-9]*)\b[^>]*>/gi)) {
    const open = m[0];
    const tag = (m[1] ?? "").toLowerCase();
    const classes = (/\sclass\s*=\s*"([^"]*)"/i.exec(open)?.[1] ?? "").split(/\s+/).filter(Boolean);
    if (!select(tag, classes)) continue;
    const start = m.index;
    const contentStart = start + open.length;
    if (VOID_TAGS.has(tag) || open.endsWith("/>")) {
      found.push({ tag, classes, open, inner: "", outer: open });
      continue;
    }
    const end = matchingEnd(html, tag, contentStart);
    found.push({
      tag,
      classes,
      open,
      inner: html.slice(contentStart, end.contentEnd),
      outer: html.slice(start, end.elementEnd),
    });
  }
  return found;
}

/** Finds the end tag that closes an element opened just before `from`. Unclosed: runs to the end. */
function matchingEnd(html: string, tag: string, from: number): { contentEnd: number; elementEnd: number } {
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi");
  re.lastIndex = from;
  let depth = 1;
  for (let m = re.exec(html); m !== null; m = re.exec(html)) {
    if (m[1] === "/") depth--;
    else if (!m[0].endsWith("/>")) depth++;
    if (depth === 0) return { contentEnd: m.index, elementEnd: m.index + m[0].length };
  }
  return { contentEnd: html.length, elementEnd: html.length };
}

const withClass = (name: string) => (_tag: string, classes: string[]) => classes.includes(name);

function textOf(html: string): string {
  return decodeHTML(html.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function hrefOf(open: string): string | null {
  const raw = /\shref\s*=\s*"([^"]*)"/i.exec(open)?.[1];
  return raw === undefined ? null : decodeHTML(raw);
}

/** Price and currency from the card's .price element: the <ins> amount if on sale, else the first amount. */
function parsePrice(card: string): { price: number | null; currency: string | null } {
  const priceEl = elements(card, withClass("price"))[0];
  if (!priceEl) return { price: null, currency: null };
  const scope = elements(priceEl.inner, (tag) => tag === "ins")[0]?.inner ?? priceEl.inner;
  const amount = elements(scope, withClass("woocommerce-Price-amount"))[0];
  if (!amount) return { price: null, currency: null };

  const symbolEl = elements(amount.inner, withClass("woocommerce-Price-currencySymbol"))[0];
  const numberText = textOf(symbolEl ? amount.inner.replace(symbolEl.outer, "") : amount.inner);
  const price = parseAmount(numberText);
  return { price, currency: price === null || !symbolEl ? null : currencyFromSymbol(textOf(symbolEl.inner)) };
}

function parseCard(card: Element, pageUrl: string): CardProduct {
  const titleEl = elements(card.inner, withClass("woocommerce-loop-product__title"))[0];
  const link =
    elements(card.inner, (tag, classes) => tag === "a" && classes.includes("woocommerce-LoopProduct-link"))[0] ??
    elements(card.inner, (tag) => tag === "a").find((a) => hrefOf(a.open) !== null);
  const stockClass = card.classes.find((c) => c === "instock" || c === "outofstock" || c === "onbackorder");
  const title = titleEl ? textOf(titleEl.inner) : "";

  return {
    title: title === "" ? null : title,
    ...parsePrice(card.inner),
    availability: stockClass === undefined ? null : toAvailability(stockClass),
    url: link ? absoluteUrl(hrefOf(link.open), pageUrl) : null,
  };
}

/** All WooCommerce product cards (elements with the classes "product" and "type-product"), in page order. */
export function parseProductCards(html: string, pageUrl: string): CardProduct[] {
  return elements(html, (_tag, classes) => classes.includes("type-product") && classes.includes("product")).map(
    (card) => parseCard(card, pageUrl),
  );
}
