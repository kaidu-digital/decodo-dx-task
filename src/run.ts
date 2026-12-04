/**
 * Full run for one provider through its API runner (path 2).
 * Saves data/runs/<provider>-api-<timestamp>.json.
 *
 *   npm run scrape -- <provider> [--target products|listing] [--limit N] [--dry-run]
 *
 *   --target products  the product pages from data/groundtruth.json (default, 69 URLs)
 *   --target listing   the category listing pages from data/groundtruth.json (4 URLs, 20 products each)
 *   --limit N          debug subset of N product pages: edge cases first (no price,
 *                      price range, on sale, not in stock), then the rest. Compare
 *                      providers on full runs only.
 *   --dry-run          print the URLs and stop. No provider call.
 */
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { runMain } from "./cli.ts";
import { GROUNDTRUTH_PATH, GroundTruthSchema, type GroundTruthProduct } from "./groundtruth.ts";
import { PROVIDERS, ProviderNameSchema, saveRun, scrape } from "./runners/index.ts";
import { safeLog } from "./secrets.ts";

const TARGETS = ["products", "listing"] as const;
type Target = (typeof TARGETS)[number];

const USAGE = `Usage: npm run scrape -- <${PROVIDERS.join("|")}> [--target ${TARGETS.join("|")}] [--limit N] [--dry-run]`;

function isEdgeCase(p: GroundTruthProduct): boolean {
  return (
    p.price === null ||
    p.priceMax !== null ||
    (p.regularPrice !== null && p.price !== null && p.regularPrice > p.price) ||
    p.availability !== "in_stock"
  );
}

function debugSubset(products: GroundTruthProduct[], n: number): GroundTruthProduct[] {
  return [...products.filter(isEdgeCase), ...products.filter((p) => !isEdgeCase(p))].slice(0, n);
}

function fail(message: string): never {
  console.error(`${message}\n${USAGE}`);
  process.exit(1);
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      target: { type: "string", default: "products" },
      limit: { type: "string" },
      "dry-run": { type: "boolean", default: false },
    },
  });

  const provider = ProviderNameSchema.safeParse(positionals[0]);
  if (!provider.success) fail(`Unknown or missing provider: ${positionals[0] ?? "(none)"}`);
  const target = values.target as Target;
  if (!TARGETS.includes(target)) fail(`Unknown target: ${values.target}`);
  const limit = values.limit === undefined ? undefined : Number(values.limit);
  if (limit !== undefined && !(Number.isInteger(limit) && limit > 0)) fail(`--limit must be a positive integer`);
  if (limit !== undefined && target !== "products") fail(`--limit works only with --target products`);

  const gt = GroundTruthSchema.parse(JSON.parse(await readFile(GROUNDTRUTH_PATH, "utf8")));
  const urls =
    target === "listing"
      ? gt.listing.map((p) => p.url)
      : (limit === undefined ? gt.products : debugSubset(gt.products, limit)).map((p) => p.url);

  console.log(
    `${provider.data} (api): ${urls.length} ${target} URLs` +
      `${limit === undefined ? "" : ` (debug subset of ${gt.products.length})`}. Ground truth from ${gt.fetchedAt}.`,
  );
  if (values["dry-run"]) {
    for (const url of urls) console.log(`  ${url}`);
    return;
  }

  const result = await scrape(provider.data, urls, {
    onResult: (r, i, n) => {
      const status = r.ok ? "ok  " : "FAIL";
      const invalid = r.invalid.length > 0 ? `, ${r.invalid.length} invalid` : "";
      const error = r.error ? ` | ${r.error}` : "";
      safeLog(`[${i + 1}/${n}] ${status} ${r.durationMs} ms, ${r.products.length} products${invalid}  ${r.url}${error}`);
    },
  });
  const file = await saveRun(result);

  const failed = result.perUrl.filter((r) => !r.ok).length;
  const invalid = result.perUrl.reduce((n, r) => n + r.invalid.length, 0);
  safeLog(
    `Done in ${(result.durationMs / 1000).toFixed(1)} s: ${urls.length - failed}/${urls.length} URLs ok, ` +
      `${result.products.length} valid products, ${invalid} invalid. ` +
      `Usage: ${result.usage.credits ?? "?"} credits, ${result.usage.costUsd ?? "?"} USD.`,
  );
  console.log(`Wrote ${file}\nNext: npm run evaluate -- ${file}`);
  if (failed === urls.length) process.exitCode = 1;
}

runMain(import.meta.url, main);
