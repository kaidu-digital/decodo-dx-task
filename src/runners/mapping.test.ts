import assert from "node:assert/strict";
import { test } from "node:test";
import { absoluteUrl, currencyFromSymbol, decodeText, parseAmount, parseJsonOrText, snippet, stringOrNull, toAvailability } from "./mapping.ts";

test("parseAmount reads numbers and price strings in both decimal styles", () => {
  assert.equal(parseAmount(589.99), 589.99);
  assert.equal(parseAmount("589.99"), 589.99);
  assert.equal(parseAmount("589,99"), 589.99);
  assert.equal(parseAmount("€589,99"), 589.99);
  assert.equal(parseAmount("1.299,99"), 1299.99);
  assert.equal(parseAmount("1,299.99"), 1299.99);
  assert.equal(parseAmount("1 299,99 €"), 1299.99);
  assert.equal(parseAmount("1,299"), 1299);
  assert.equal(parseAmount("1.299.000"), 1299000);
  assert.equal(parseAmount("149"), 149);
  assert.equal(parseAmount(""), null);
  assert.equal(parseAmount("n/a"), null);
  assert.equal(parseAmount(null), null);
  assert.equal(parseAmount(undefined), null);
});

test("absoluteUrl resolves relative URLs against the page", () => {
  const page = "https://1dronas.lt/produkto-kategorija/orlaiviai/";
  assert.equal(absoluteUrl("/produktas/a/", page), "https://1dronas.lt/produktas/a/");
  assert.equal(absoluteUrl("https://1dronas.lt/produktas/b/", page), "https://1dronas.lt/produktas/b/");
  assert.equal(absoluteUrl("", page), null);
  assert.equal(absoluteUrl(undefined, page), null);
});

test("decodeText decodes HTML entities and collapses whitespace", () => {
  assert.equal(decodeText("BETAFPV Meteor65 Pro II &#8211;  FPV\n kit"), "BETAFPV Meteor65 Pro II – FPV kit");
  assert.equal(decodeText(42), null);
});

test("stringOrNull keeps strings and turns the rest into null", () => {
  assert.equal(stringOrNull("EUR"), "EUR");
  assert.equal(stringOrNull(undefined), null);
});

test("toAvailability maps stock values and keeps unknown values", () => {
  assert.equal(toAvailability("in_stock"), "in_stock");
  assert.equal(toAvailability("InStock"), "in_stock");
  assert.equal(toAvailability("https://schema.org/OutOfStock"), "out_of_stock");
  assert.equal(toAvailability("instock"), "in_stock");
  assert.equal(toAvailability("outofstock"), "out_of_stock");
  assert.equal(toAvailability("onbackorder"), "backorder");
  assert.equal(toAvailability("Turime"), "Turime"); // not ours to guess: fails validation
  assert.equal(toAvailability(null), null);
  assert.equal(toAvailability(""), null);
});

test("currencyFromSymbol maps symbols and ISO codes", () => {
  assert.equal(currencyFromSymbol("&euro;"), "EUR");
  assert.equal(currencyFromSymbol("€"), "EUR");
  assert.equal(currencyFromSymbol("USD"), "USD");
  assert.equal(currencyFromSymbol("¤"), null);
  assert.equal(currencyFromSymbol(null), null);
});

test("snippet and parseJsonOrText", () => {
  assert.equal(snippet("a\n  b", 10), "a b");
  assert.equal(snippet("x".repeat(20), 5), "xxxxx...");
  assert.deepEqual(parseJsonOrText('{"a":1}'), { a: 1 });
  assert.equal(parseJsonOrText("<html>"), "<html>");
});
