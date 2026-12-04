/** Response mapping of each runner, with small hand-made fixtures (no keys, no real responses). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { decodoResult } from "./decodo.ts";
import { firecrawlUsage, mapFirecrawlProducts } from "./firecrawl.ts";
import { mapZyteProducts } from "./zyte.ts";

const PAGE = "https://1dronas.lt/produkto-kategorija/orlaiviai/";

test("decodoResult takes the content and target status of results[0]", () => {
  const body = { results: [{ content: "<html></html>", headers: {}, cookies: [], status_code: 200, task_id: "1" }] };
  assert.deepEqual(decodoResult(body), { content: "<html></html>", statusCode: 200 });
  assert.deepEqual(decodoResult({ results: [{ content: "x" }] }), { content: "x", statusCode: null });
  assert.equal(decodoResult({ results: [] }), null);
  assert.equal(decodoResult({ message: "Unauthorized" }), null);
  assert.equal(decodoResult("not json"), null);
});

test("mapFirecrawlProducts changes only the format", () => {
  const body = {
    success: true,
    data: {
      json: {
        products: [
          { title: "A &amp; B", price: 589.99, currency: "EUR", availability: "in_stock", url: "https://1dronas.lt/produktas/a/" },
          { title: "C", price: "679,99", currency: "EUR", availability: "InStock", url: "/produktas/c/" },
          { title: "D", price: null, currency: null, availability: "sold", url: "https://1dronas.lt/produktas/d/" },
          { title: "E" },
        ],
      },
      metadata: { creditsUsed: 5, statusCode: 200 },
    },
  };
  assert.deepEqual(mapFirecrawlProducts(body, PAGE), [
    { title: "A & B", price: 589.99, currency: "EUR", availability: "in_stock", url: "https://1dronas.lt/produktas/a/" },
    { title: "C", price: 679.99, currency: "EUR", availability: "in_stock", url: "https://1dronas.lt/produktas/c/" },
    { title: "D", price: null, currency: null, availability: "sold", url: "https://1dronas.lt/produktas/d/" },
    { title: "E", price: null, currency: null, availability: null, url: null },
  ]);
  assert.deepEqual(firecrawlUsage(body), { credits: 5, costUsd: null });
  assert.deepEqual(firecrawlUsage({ success: true, data: { metadata: {} } }), { credits: null, costUsd: null });
  assert.equal(mapFirecrawlProducts({ success: true, data: { markdown: "" } }, PAGE), null);
});

test("mapZyteProducts keeps Zyte's price field and sets availability to null", () => {
  const body = {
    url: PAGE,
    statusCode: 200,
    productList: {
      products: [
        // A range card: Zyte put the top of the range in price. The runner keeps it.
        { name: "Range Drone", price: "679.99", regularPrice: "589.99", currency: "EUR", currencyRaw: "€", url: "https://1dronas.lt/produktas/range/", metadata: { probability: 0.9 } },
        { name: "No &quot;price&quot;", url: "/produktas/no-price/", metadata: {} },
      ],
    },
  };
  assert.deepEqual(mapZyteProducts(body, PAGE), [
    { title: "Range Drone", price: 679.99, currency: "EUR", availability: null, url: "https://1dronas.lt/produktas/range/" },
    { title: 'No "price"', price: null, currency: null, availability: null, url: "https://1dronas.lt/produktas/no-price/" },
  ]);
  assert.equal(mapZyteProducts({ statusCode: 200 }, PAGE), null);
});
