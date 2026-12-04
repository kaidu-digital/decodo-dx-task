import { z } from "zod";
import { ProductSchema } from "../schema.ts";

export const PROVIDERS = ["decodo", "firecrawl", "zyte"] as const;
export const ProviderNameSchema = z.enum(PROVIDERS);
export type ProviderName = z.infer<typeof ProviderNameSchema>;

/** How the products were fetched: api = our runner code (path 2), mcp = an agent session (path 3). */
export const RunPathSchema = z.enum(["api", "mcp"]);
export type RunPath = z.infer<typeof RunPathSchema>;

/** What one call used. Fill in what the provider reports or what you can compute; leave the rest null. */
export const UsageSchema = z.object({
  /** The provider's own billing unit (credits, requests, ...). */
  credits: z.number().nonnegative().nullable(),
  /** Money in USD, reported or computed from the price list. */
  costUsd: z.number().nonnegative().nullable(),
});
export type Usage = z.infer<typeof UsageSchema>;

/** What a provider runner returns for one URL. */
export interface RunnerOutput {
  /** Products as the provider gave them, mapped to the Product shape. scrape() validates them. */
  products: unknown[];
  usage: Usage;
  /** Provider response body as received. scrape() strips auth headers and key values from it. */
  raw: unknown;
  /** Set when the call failed but still used credits, so the usage is kept. Otherwise throw. */
  error?: string;
}

/** One provider. Each runner reads its own key with requireKey() from ../env.ts. */
export interface ProviderRunner {
  readonly name: ProviderName;
  scrapeUrl(url: string): Promise<RunnerOutput>;
}

export const InvalidProductSchema = z.object({
  input: z.unknown(),
  issues: z.array(z.string()),
});

export const UrlResultSchema = z.object({
  url: z.string(),
  startedAt: z.string(),
  /** Wall time of the runner call for this URL, in ms. */
  durationMs: z.number().nonnegative(),
  ok: z.boolean(),
  error: z.string().nullable(),
  products: z.array(ProductSchema),
  /** Items the provider returned that do not match ProductSchema. */
  invalid: z.array(InvalidProductSchema),
  usage: UsageSchema,
  raw: z.unknown(),
});
export type UrlResult = z.infer<typeof UrlResultSchema>;

/** The result of scrape(), and the format of a run file data/runs/<provider>-<path>-<timestamp>.json. */
export const ScrapeResultSchema = z.object({
  provider: ProviderNameSchema,
  path: RunPathSchema,
  startedAt: z.string(),
  finishedAt: z.string(),
  durationMs: z.number().nonnegative(),
  /** All valid products from all URLs. */
  products: z.array(ProductSchema),
  /** Totals over all URLs. */
  usage: UsageSchema,
  perUrl: z.array(UrlResultSchema),
});
export type ScrapeResult = z.infer<typeof ScrapeResultSchema>;
