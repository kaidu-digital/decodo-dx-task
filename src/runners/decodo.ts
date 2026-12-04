/**
 * Decodo Web Data API: POST https://data.decodo.com/v1/scrape with default settings
 * (no target template, default premium proxy pool, no JavaScript rendering).
 *
 * Docs used:
 * - https://help.decodo.com/llms.txt
 * - https://help.decodo.com/docs/web-data-api-introduction.md (base URL, Bearer auth)
 * - https://help.decodo.com/docs/web-data-api-scrape-quick-start.md (request and response)
 * - https://help.decodo.com/docs/web-data-api-scrape-parameters.md (no cache parameter)
 * - https://help.decodo.com/docs/web-data-api-response-codes.md
 * - https://help.decodo.com/docs/web-data-api-billing.md
 *
 * Decodo has no structured extraction for sites outside its target templates (`parse` works
 * only for templates). So we ask for the HTML and parse the WooCommerce product cards in our
 * own code (./decodo-parse.ts). Decodo's accuracy here measures our parser, not Decodo.
 *
 * The /scrape parameters have no cache option, so every request is a live fetch.
 * Official Node SDK: @decodo/sdk-ts (https://help.decodo.com/docs/typescript-sdk.md). Not used: plain fetch.
 */
import { requireKey } from "../env.ts";
import { parseProductCards } from "./decodo-parse.ts";
import { REQUEST_TIMEOUT_MS, parseJsonOrText, snippet } from "./mapping.ts";
import type { ProviderRunner, RunnerOutput, Usage } from "./types.ts";

const ENDPOINT = "https://data.decodo.com/v1/scrape";

// Free plan rate for /scrape with the default premium proxy pool and no JavaScript rendering:
// $1.00 per 1K successful requests. https://help.decodo.com/docs/web-data-api-billing.md
// The response does not report usage, so credits stay null.
const COST_PER_REQUEST_USD = 1.0 / 1000;

interface DecodoResult {
  content: string;
  statusCode: number | null;
}

/** The first result of a /scrape response: the page content and the target's status code. */
export function decodoResult(body: unknown): DecodoResult | null {
  const results = (body as { results?: unknown } | null)?.results;
  const first: unknown = Array.isArray(results) ? results[0] : undefined;
  if (typeof first !== "object" || first === null) return null;
  const { content, status_code } = first as { content?: unknown; status_code?: unknown };
  if (typeof content !== "string") return null;
  return { content, statusCode: typeof status_code === "number" ? status_code : null };
}

export const decodo: ProviderRunner = {
  name: "decodo",
  async scrapeUrl(url): Promise<RunnerOutput> {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${requireKey("DECODO_API_KEY")}`,
      },
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Decodo HTTP ${res.status}: ${snippet(text)}`);

    // A 200 with a result is a successful, billed request.
    const body = parseJsonOrText(text);
    const usage: Usage = { credits: null, costUsd: COST_PER_REQUEST_USD };
    const result = decodoResult(body);
    if (!result) return { products: [], usage, raw: body, error: `Decodo: no results[0].content in the response: ${snippet(text)}` };
    if (result.statusCode !== null && result.statusCode !== 200) {
      return { products: [], usage, raw: body, error: `Decodo: the target returned HTTP ${result.statusCode}` };
    }
    return { products: parseProductCards(result.content, url), usage, raw: body };
  },
};
