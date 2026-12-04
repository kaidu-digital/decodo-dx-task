/**
 * Compares a run file with the ground truth, field by field.
 *
 *   npm run evaluate -- data/runs/<provider>-<path>-<timestamp>.json [--listing-page N]
 *
 * Scope (the products a run is scored on):
 * - default: the products the run requested if it is a run of product pages only,
 *   else the whole category (listing runs, mcp output).
 * - --listing-page N: only the products on category listing page N (20 on page 1),
 *   from data/groundtruth.json. For a run that was asked for one listing page.
 *
 * Run file forms:
 * - api: the full ScrapeResult that `npm run scrape` writes.
 * - mcp: the final JSON of a path 3 session, saved as it is: a product array or
 *   { "products": [...] }. Provider and path come from the file name. Timing and usage
 *   are not in the file; take them from the session transcript.
 *
 * Skeleton: products are matched by normalised URL, fields are compared exactly after
 * light normalisation. Open decisions are marked TODO.
 */
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { decodeHTML } from "entities";
import { runMain } from "./cli.ts";
import { GROUNDTRUTH_PATH, GroundTruthSchema, type GroundTruth, type GroundTruthProduct } from "./groundtruth.ts";
import {
  ProviderNameSchema,
  RunPathSchema,
  ScrapeResultSchema,
  type ProviderName,
  type RunPath,
  type UrlResult,
  type Usage,
} from "./runners/index.ts";
import { ProductSchema, type Product } from "./schema.ts";
import { safeJson } from "./secrets.ts";
import { normalizeUrl } from "./url.ts";

const FIELDS = ["title", "price", "currency", "availability", "url"] as const;
type Field = (typeof FIELDS)[number];

const PRICE_TOLERANCE = 0.005;
const EVALS_DIR = new URL("../data/evals/", import.meta.url);
const RUN_FILE_NAME = /^(?<provider>[a-z]+)-(?<path>[a-z]+)-.+\.json$/;

// ---------------------------------------------------------------------------
// Loading

/** A run in one shape, whichever file form it came from. */
export interface LoadedRun {
  provider: ProviderName;
  path: RunPath;
  startedAt: string | null;
  products: Product[];
  /** Items that do not match ProductSchema. */
  invalid: number;
  /** Per-URL results. Empty for mcp output. */
  perUrl: UrlResult[];
  durationMs: number | null;
  usage: Usage | null;
}

export async function loadRun(file: string): Promise<LoadedRun> {
  const data: unknown = JSON.parse(await readFile(file, "utf8"));

  const full = ScrapeResultSchema.safeParse(data);
  if (full.success) {
    const r = full.data;
    return {
      ...r,
      invalid: r.perUrl.reduce((n, u) => n + u.invalid.length, 0),
    };
  }

  // Bare product list (mcp output).
  const items = Array.isArray(data)
    ? data
    : typeof data === "object" && data !== null && Array.isArray((data as { products?: unknown }).products)
      ? ((data as { products: unknown[] }).products)
      : null;
  if (items === null) {
    throw new Error(`${file}: neither a run result nor a product list. ScrapeResult errors:\n${full.error.message}`);
  }
  const name = RUN_FILE_NAME.exec(path.basename(file))?.groups;
  const provider = ProviderNameSchema.safeParse(name?.provider);
  const runPath = RunPathSchema.safeParse(name?.path);
  if (!provider.success || !runPath.success) {
    throw new Error(`${file}: a product list needs the file name <provider>-<path>-<timestamp>.json`);
  }

  const products: Product[] = [];
  let invalid = 0;
  for (const item of items) {
    const parsed = ProductSchema.safeParse(item);
    if (parsed.success) products.push(parsed.data);
    else invalid++;
  }
  return {
    provider: provider.data,
    path: runPath.data,
    startedAt: (await stat(file)).mtime.toISOString(), // file time: close to the end of the session
    products,
    invalid,
    perUrl: [],
    durationMs: null,
    usage: null,
  };
}

// ---------------------------------------------------------------------------
// Normalisation

export function normalizeTitle(raw: string): string {
  return decodeHTML(raw).normalize("NFC").replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------------------
// Comparison

interface FieldResult {
  field: Field;
  ok: boolean;
  expected: unknown;
  actual: unknown;
  hint?: string;
}

function compareField(field: Field, gt: GroundTruthProduct, run: Product): FieldResult {
  const base = { field, expected: gt[field], actual: run[field] };
  switch (field) {
    case "title":
      // TODO: decide on case, dash variants and truncated titles ("..."). Now: exact after normalisation.
      return { ...base, ok: normalizeTitle(gt.title) === normalizeTitle(run.title) };

    case "price": {
      const ok =
        gt.price === null || run.price === null
          ? gt.price === run.price
          : Math.abs(gt.price - run.price) < PRICE_TOLERANCE;
      if (ok || run.price === null) return { ...base, ok };
      // TODO: decide if the top of a price range counts as correct. Now: only the lowest price does.
      if (gt.priceMax !== null && Math.abs(gt.priceMax - run.price) < PRICE_TOLERANCE) {
        return { ...base, ok, hint: "top of the price range" };
      }
      if (gt.regularPrice !== null && gt.regularPrice !== gt.price && Math.abs(gt.regularPrice - run.price) < PRICE_TOLERANCE) {
        return { ...base, ok, hint: "price before sale" };
      }
      return { ...base, ok };
    }

    case "currency":
      return { ...base, ok: gt.currency === run.currency };

    case "availability":
      return { ...base, ok: gt.availability === run.availability };

    case "url":
      // Products are matched by URL, so this is always true for a matched product.
      return { ...base, ok: normalizeUrl(gt.url) === normalizeUrl(run.url) };
  }
}

interface FieldStats {
  correct: number;
  wrong: number;
  missing: number;
  /** correct / expected products (missing products count as wrong). */
  accuracy: number;
}

export interface EvaluateOptions {
  /** Score only the products on this category listing page (1-based). */
  listingPage?: number;
}

/** The ground-truth products a run is scored on, and a label for the report. */
function scopeOf(gt: GroundTruth, run: LoadedRun, options: EvaluateOptions) {
  const gtKeys = new Set(gt.products.map((p) => normalizeUrl(p.url)));

  if (options.listingPage !== undefined) {
    const page = gt.listing.find((p) => p.page === options.listingPage);
    if (!page) {
      throw new Error(`Listing page ${options.listingPage} is not in the ground truth (pages 1 to ${gt.listing.length}).`);
    }
    const onPage = new Set(page.productUrls.map(normalizeUrl));
    const expected = gt.products.filter((p) => onPage.has(normalizeUrl(p.url)));
    return { gtKeys, expected, label: `listing page ${page.page} (${expected.length} products)` };
  }

  // A run of product pages only is scored on the products it requested;
  // a listing run (or mcp output) is scored on the whole category.
  const requested = new Set(run.perUrl.map((u) => normalizeUrl(u.url)));
  if (requested.size > 0 && [...requested].every((k) => gtKeys.has(k))) {
    const expected = gt.products.filter((p) => requested.has(normalizeUrl(p.url)));
    return { gtKeys, expected, label: `${expected.length} requested product pages` };
  }
  return { gtKeys, expected: gt.products, label: `whole category (${gt.products.length} products)` };
}

export function evaluate(gt: GroundTruth, run: LoadedRun, options: EvaluateOptions = {}) {
  const { gtKeys, expected, label } = scopeOf(gt, run, options);
  const expectedKeys = new Set(expected.map((p) => normalizeUrl(p.url)));

  // Index the run by URL. A product's record from its own page wins over records
  // from other pages (listing, related products); otherwise the first record wins.
  // TODO: fall back to title matching when a provider returns no URL or a wrong one.
  const runByUrl = new Map<string, Product>();
  for (const u of run.perUrl) {
    const pageKey = normalizeUrl(u.url);
    const own = u.products.find((p) => normalizeUrl(p.url) === pageKey);
    if (own && !runByUrl.has(pageKey)) runByUrl.set(pageKey, own);
  }
  for (const p of run.products) {
    const key = normalizeUrl(p.url);
    if (!runByUrl.has(key)) runByUrl.set(key, p);
  }
  const duplicates = run.products.length - runByUrl.size;
  // extra: not in the category at all. outOfScope: in the category, but not in the scope
  // (another listing page, or a related product on a product page). Neither is scored.
  const extra = [...runByUrl].filter(([key]) => !gtKeys.has(key)).map(([, p]) => p.url);
  const outOfScope = [...runByUrl].filter(([key]) => gtKeys.has(key) && !expectedKeys.has(key)).map(([, p]) => p.url);

  const counts = Object.fromEntries(FIELDS.map((f) => [f, { correct: 0, wrong: 0, missing: 0 }])) as Record<
    Field,
    Omit<FieldStats, "accuracy">
  >;
  const missing: string[] = [];
  const mismatches: (FieldResult & { url: string })[] = [];
  let allFieldsCorrect = 0;

  for (const g of expected) {
    const r = runByUrl.get(normalizeUrl(g.url));
    if (!r) {
      missing.push(g.url);
      for (const f of FIELDS) counts[f].missing++;
      continue;
    }
    let productOk = true;
    for (const f of FIELDS) {
      const res = compareField(f, g, r);
      if (res.ok) {
        counts[f].correct++;
      } else {
        counts[f].wrong++;
        productOk = false;
        mismatches.push({ url: g.url, ...res });
      }
    }
    if (productOk) allFieldsCorrect++;
  }

  const total = expected.length;
  const fields = Object.fromEntries(
    FIELDS.map((f) => [f, { ...counts[f], accuracy: ratio(counts[f].correct, total) }]),
  ) as Record<Field, FieldStats>;
  const durations = run.perUrl.map((u) => u.durationMs);
  const gtAgeMs = run.startedAt === null ? Number.NaN : Date.parse(run.startedAt) - Date.parse(gt.fetchedAt);

  return {
    provider: run.provider,
    path: run.path,
    runStartedAt: run.startedAt,
    groundTruthFetchedAt: gt.fetchedAt,
    groundTruthAgeHours: Number.isFinite(gtAgeMs) ? round(gtAgeMs / 3_600_000, 1) : null,
    scope: label,
    products: {
      expected: total,
      matched: total - missing.length,
      missing: missing.length,
      extra: extra.length,
      outOfScope: outOfScope.length,
      duplicates,
      invalid: run.invalid,
      allFieldsCorrect,
      allFieldsAccuracy: ratio(allFieldsCorrect, total),
    },
    fields,
    urls: {
      total: run.perUrl.length,
      failed: run.perUrl.filter((u) => !u.ok).length,
    },
    timingMs: {
      total: run.durationMs,
      mean: durations.length ? round(durations.reduce((a, b) => a + b, 0) / durations.length) : null,
      p50: percentile(durations, 0.5),
      p95: percentile(durations, 0.95),
      max: durations.length ? Math.max(...durations) : null,
    },
    usage: run.usage,
    missing,
    extra,
    outOfScope,
    mismatches,
  };
}
export type Evaluation = ReturnType<typeof evaluate>;

// ---------------------------------------------------------------------------
// Helpers

function ratio(n: number, d: number): number {
  return d === 0 ? 0 : round(n / d, 4);
}

function round(n: number, digits = 0): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

function percentile(values: number[], q: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(q * sorted.length) - 1)] ?? null;
}

// ---------------------------------------------------------------------------

const USAGE = "Usage: npm run evaluate -- data/runs/<provider>-<path>-<timestamp>.json [--listing-page N]";

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { "listing-page": { type: "string" } },
  });
  const runPath = positionals[0];
  const listingPage = values["listing-page"] === undefined ? undefined : Number(values["listing-page"]);
  if (!runPath || positionals.length > 1 || (listingPage !== undefined && !(Number.isInteger(listingPage) && listingPage > 0))) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }

  const gt = GroundTruthSchema.parse(JSON.parse(await readFile(GROUNDTRUTH_PATH, "utf8")));
  const result = evaluate(gt, await loadRun(runPath), listingPage === undefined ? {} : { listingPage });

  const p = result.products;
  console.log(
    `Provider: ${result.provider} (${result.path})   scope: ${result.scope}   ` +
      `ground truth age at run start: ${result.groundTruthAgeHours ?? "?"} h`,
  );
  console.log(
    `Products: ${p.matched}/${p.expected} matched, ${p.missing} missing, ${p.extra} extra, ` +
      `${p.outOfScope} out of scope, ${p.duplicates} duplicates, ${p.invalid} invalid. All fields correct: ${p.allFieldsCorrect}/${p.expected}.`,
  );
  console.table(result.fields);
  console.log(`URLs: ${result.urls.total}, failed ${result.urls.failed}. Timing (ms):`, result.timingMs);
  console.log("Usage:", result.usage ?? "not in the file");

  await mkdir(EVALS_DIR, { recursive: true });
  const suffix = listingPage === undefined ? "" : `.listing-page-${listingPage}`;
  const outFile = new URL(`${path.basename(runPath, ".json")}${suffix}.eval.json`, EVALS_DIR);
  await writeFile(outFile, `${safeJson(result)}\n`);
  console.log(`Wrote ${fileURLToPath(outFile)}`);
}

runMain(import.meta.url, main);
