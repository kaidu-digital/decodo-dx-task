/**
 * One interface for all providers:
 *
 *   const result = await scrape("firecrawl", urls);
 *   await saveRun(result); // data/runs/firecrawl-api-<timestamp>.json
 *
 * URLs run one at a time, at most one per second (the providers fetch from the shop),
 * so the per-URL timings stay comparable across providers.
 * Raw responses and errors are sanitised (auth headers and key values removed) as soon as
 * they are captured, so nothing downstream sees a secret.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { ProductSchema, type Product } from "../schema.ts";
import { redactText, safeJson, sanitize } from "../secrets.ts";
import { decodo } from "./decodo.ts";
import { firecrawl } from "./firecrawl.ts";
import { zyte } from "./zyte.ts";
import type { ProviderName, ProviderRunner, ScrapeResult, UrlResult, Usage } from "./types.ts";

export * from "./types.ts";

const RUNNERS: Record<ProviderName, ProviderRunner> = { decodo, firecrawl, zyte };

/** Minimum time between the starts of two URLs: at most 1 request per second to the shop. */
const MIN_URL_INTERVAL_MS = 1000;

export const RUNS_DIR = new URL("../../data/runs/", import.meta.url);

export interface ScrapeOptions {
  /** Called after each URL, e.g. for progress output. */
  onResult?: (result: UrlResult, index: number, total: number) => void;
}

export async function scrape(
  provider: ProviderName,
  urls: readonly string[],
  options: ScrapeOptions = {},
): Promise<ScrapeResult> {
  const runner = RUNNERS[provider];
  const startedAt = new Date().toISOString();
  const t0 = performance.now();

  const perUrl: UrlResult[] = [];
  let lastStart = Number.NEGATIVE_INFINITY;
  for (const [index, url] of urls.entries()) {
    const wait = lastStart + MIN_URL_INTERVAL_MS - performance.now();
    if (wait > 0) await sleep(wait);
    lastStart = performance.now();

    const result = await scrapeOne(runner, url);
    perUrl.push(result);
    options.onResult?.(result, index, urls.length);
  }

  return {
    provider,
    path: "api",
    startedAt,
    finishedAt: new Date().toISOString(),
    durationMs: Math.round(performance.now() - t0),
    products: perUrl.flatMap((r) => r.products),
    usage: sumUsage(perUrl.map((r) => r.usage)),
    perUrl,
  };
}

/** Writes data/runs/<provider>-<path>-<timestamp>.json, sanitised. Returns the file path. */
export async function saveRun(result: ScrapeResult): Promise<string> {
  await mkdir(RUNS_DIR, { recursive: true });
  const stamp = result.startedAt.replace(/[:.]/g, "-");
  const file = new URL(`${result.provider}-${result.path}-${stamp}.json`, RUNS_DIR);
  await writeFile(file, `${safeJson(result)}\n`);
  return fileURLToPath(file);
}

async function scrapeOne(runner: ProviderRunner, url: string): Promise<UrlResult> {
  const startedAt = new Date().toISOString();
  const t0 = performance.now();
  try {
    const out = await runner.scrapeUrl(url);
    const durationMs = Math.round(performance.now() - t0);

    const products: Product[] = [];
    const invalid: UrlResult["invalid"] = [];
    for (const item of out.products) {
      const parsed = ProductSchema.safeParse(item);
      if (parsed.success) {
        products.push(parsed.data);
      } else {
        invalid.push({
          input: sanitize(item),
          issues: parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
        });
      }
    }

    return {
      url,
      startedAt,
      durationMs,
      ok: out.error === undefined,
      error: out.error === undefined ? null : redactText(out.error),
      products,
      invalid,
      usage: out.usage,
      raw: sanitize(out.raw),
    };
  } catch (err) {
    return {
      url,
      startedAt,
      durationMs: Math.round(performance.now() - t0),
      ok: false,
      error: redactText(err instanceof Error ? err.message : String(err)),
      products: [],
      invalid: [],
      usage: { credits: null, costUsd: null },
      raw: null,
    };
  }
}

function sumUsage(items: Usage[]): Usage {
  const sum = (values: (number | null)[]): number | null => {
    const known = values.filter((v): v is number => v !== null);
    return known.length === 0 ? null : known.reduce((a, b) => a + b, 0);
  };
  return {
    credits: sum(items.map((u) => u.credits)),
    costUsd: sum(items.map((u) => u.costUsd)),
  };
}
