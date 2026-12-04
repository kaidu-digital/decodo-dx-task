/**
 * Firecrawl: POST https://api.firecrawl.dev/v2/scrape with the JSON format
 * (LLM extraction against productListJsonSchema) and maxAge 0.
 *
 * Docs used:
 * - https://docs.firecrawl.dev/llms.txt and https://www.firecrawl.dev/llms.txt
 * - https://docs.firecrawl.dev/features/scrape.md (JSON format, caching and maxAge, credits)
 * - https://docs.firecrawl.dev/features/llm-extract.md (v2 format object with schema and prompt)
 * - https://docs.firecrawl.dev/api-reference/endpoint/scrape.md (request and response schema)
 *
 * maxAge 0: always fetch fresh. The default serves a cached copy up to 2 days old.
 * Official Node SDK: `firecrawl` on npm (https://docs.firecrawl.dev/sdks/overview.md). Not used: plain fetch.
 */
import { requireKey } from "../env.ts";
import { productListJsonSchema } from "../schema.ts";
import { REQUEST_TIMEOUT_MS, absoluteUrl, decodeText, parseAmount, parseJsonOrText, snippet, stringOrNull, toAvailability } from "./mapping.ts";
import type { ProviderRunner, RunnerOutput, Usage } from "./types.ts";

const ENDPOINT = "https://api.firecrawl.dev/v2/scrape";

export const FIRECRAWL_PROMPT = [
  "Extract every product on this page.",
  "title: the full product name as the page shows it.",
  "url: the absolute URL of the product page.",
  "price: a number in major currency units. If the product is on sale, use the new price. If the page shows a price range, use the lowest price. If the page shows no price, use null.",
  "currency: the ISO 4217 code of the price, or null if there is no price.",
  "availability: in_stock, out_of_stock or backorder.",
].join("\n");

/** Products from a /v2/scrape response (data.json.products), with format-only mapping. */
export function mapFirecrawlProducts(body: unknown, pageUrl: string): unknown[] | null {
  const json = (body as { data?: { json?: unknown } } | null)?.data?.json;
  const products = (json as { products?: unknown } | null | undefined)?.products;
  if (!Array.isArray(products)) return null;
  return products.map((p: unknown) => {
    const item = (typeof p === "object" && p !== null ? p : {}) as Record<string, unknown>;
    return {
      title: decodeText(item.title),
      price: item.price === null || item.price === undefined ? null : parseAmount(item.price),
      currency: stringOrNull(item.currency),
      availability: toAvailability(item.availability),
      url: absoluteUrl(item.url, pageUrl),
    };
  });
}

/**
 * Credits the response reports (data.metadata.creditsUsed), else null.
 * Cost in USD: null. The free plan is 1,000 credits a month at no charge, so it has no
 * per-credit price (https://www.firecrawl.dev/llms.txt, "Free (1,000 credits a month, no card)").
 */
export function firecrawlUsage(body: unknown): Usage {
  const credits = (body as { data?: { metadata?: { creditsUsed?: unknown } } } | null)?.data?.metadata?.creditsUsed;
  return { credits: typeof credits === "number" ? credits : null, costUsd: null };
}

export const firecrawl: ProviderRunner = {
  name: "firecrawl",
  async scrapeUrl(url): Promise<RunnerOutput> {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${requireKey("FIRECRAWL_API_KEY")}`,
      },
      body: JSON.stringify({
        url,
        formats: [{ type: "json", schema: productListJsonSchema, prompt: FIRECRAWL_PROMPT }],
        maxAge: 0,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Firecrawl HTTP ${res.status}: ${snippet(text)}`);

    const body = parseJsonOrText(text);
    const usage = firecrawlUsage(body);
    if ((body as { success?: unknown } | null)?.success !== true) {
      return { products: [], usage, raw: body, error: `Firecrawl: success is not true: ${snippet(text)}` };
    }
    const products = mapFirecrawlProducts(body, url);
    if (products === null) return { products: [], usage, raw: body, error: "Firecrawl: no data.json.products in the response" };
    return { products, usage, raw: body };
  },
};
