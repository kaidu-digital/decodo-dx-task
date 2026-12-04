/**
 * Zyte API: POST https://api.zyte.com/v1/extract with productList (Zyte's AI extraction)
 * and extractFrom "httpResponseBody".
 *
 * Docs used:
 * - https://docs.zyte.com/llms.txt
 * - https://docs.zyte.com/zyte-api/usage/extract/index.md (endpoint, Basic auth, extraction source)
 * - https://docs.zyte.com/zyte-api/usage/reference.md (request fields, ProductList response schema)
 * - https://docs.zyte.com/zyte-api/usage/errors.md (error responses)
 * - https://docs.zyte.com/zyte-api/pricing.md
 *
 * In the MCP trial, browser mode (extract_from_browser) failed with a ban error
 * ("could not get a ban-free response in a reasonable time", /download/temporary-error),
 * and HTTP mode worked. So this runner extracts from the HTTP response body.
 *
 * Product-list items have no availability field (only the single-product types have one),
 * so availability is null.
 * Zyte has no cache option for /v1/extract: every request is a live fetch.
 * No official Node SDK (the docs list a Python client, a CLI and a Scrapy plugin). Plain fetch.
 */
import { requireKey } from "../env.ts";
import { REQUEST_TIMEOUT_MS, absoluteUrl, decodeText, parseAmount, parseJsonOrText, snippet, stringOrNull } from "./mapping.ts";
import type { ProviderRunner, RunnerOutput, Usage } from "./types.ts";

const ENDPOINT = "https://api.zyte.com/v1/extract";

// The response reports no cost, and the price per request depends on the website's tier,
// which Zyte assigns and does not report (https://docs.zyte.com/zyte-api/pricing.md,
// "Request costs"). The free plan is a $5 credit, not a price per request. So both stay null.
const USAGE: Usage = { credits: null, costUsd: null };

/** Products from an /extract response (productList.products), with format-only mapping. */
export function mapZyteProducts(body: unknown, pageUrl: string): unknown[] | null {
  const products = (body as { productList?: { products?: unknown } } | null)?.productList?.products;
  if (!Array.isArray(products)) return null;
  return products.map((p: unknown) => {
    const item = (typeof p === "object" && p !== null ? p : {}) as Record<string, unknown>;
    return {
      title: decodeText(item.name),
      price: parseAmount(item.price),
      currency: stringOrNull(item.currency),
      availability: null, // not in Zyte's product-list item schema
      url: absoluteUrl(item.url, pageUrl),
    };
  });
}

export const zyte: ProviderRunner = {
  name: "zyte",
  async scrapeUrl(url): Promise<RunnerOutput> {
    // Basic auth: the API key is the user name, the password is empty.
    const auth = Buffer.from(`${requireKey("ZYTE_API_KEY")}:`).toString("base64");
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Basic ${auth}` },
      body: JSON.stringify({ url, productList: true, extractFrom: "httpResponseBody" }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const text = await res.text();
    // Unsuccessful responses are not charged (pricing.md, "Successful responses").
    if (!res.ok) throw new Error(`Zyte HTTP ${res.status}: ${snippet(text)}`);

    const body = parseJsonOrText(text);
    const statusCode = (body as { statusCode?: unknown } | null)?.statusCode;
    if (typeof statusCode === "number" && statusCode !== 200) {
      return { products: [], usage: USAGE, raw: body, error: `Zyte: the target returned HTTP ${statusCode}` };
    }
    const products = mapZyteProducts(body, url);
    if (products === null) return { products: [], usage: USAGE, raw: body, error: "Zyte: no productList.products in the response" };
    return { products, usage: USAGE, raw: body };
  },
};
