/**
 * Builds data/groundtruth.json. The HTML category listing pages decide which products are
 * in the category (and their order); the shop's public WooCommerce Store API gives the
 * field values.
 *
 *   npm run groundtruth
 *
 * Talks only to 1dronas.lt (no scraping provider). At most 1 request per second:
 * 2 Store API requests and 1 per listing page (4 now).
 */
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { decodeHTML } from "entities";
import { z } from "zod";
import { runMain } from "./cli.ts";
import { AvailabilitySchema, ProductSchema, type Availability } from "./schema.ts";
import { SHOP_ORIGIN, normalizeUrl } from "./url.ts";

const STORE_API = `${SHOP_ORIGIN}/wp-json/wc/store/v1`;
const CATEGORY_SLUG = "orlaiviai";
const PER_PAGE = 100; // Store API maximum
const MAX_LISTING_PAGES = 10; // stop if pagination loops or the category grows a lot
const MIN_REQUEST_INTERVAL_MS = 1100; // at most 1 request per second, with a small margin
const USER_AGENT = "store-api-groundtruth/1.0";

export const GROUNDTRUTH_PATH = new URL("../data/groundtruth.json", import.meta.url);

// ---------------------------------------------------------------------------
// Output format

export const GroundTruthProductSchema = ProductSchema.extend({
  /** WooCommerce product ID. */
  id: z.number().int(),
  /** WooCommerce product type: simple, variable, ... */
  type: z.string(),
  /** The shop always knows the stock state, so the ground truth never has null here. */
  availability: AvailabilitySchema,
  /** Top of the price range when variations have different prices, else null. */
  priceMax: z.number().nonnegative().nullable(),
  /** Price before sale. Equal to price when the product is not on sale. */
  regularPrice: z.number().nonnegative().nullable(),
});
export type GroundTruthProduct = z.infer<typeof GroundTruthProductSchema>;

export const GroundTruthSchema = z.object({
  source: z.string(),
  fetchedAt: z.string(),
  category: z.object({
    id: z.number().int(),
    name: z.string(),
    slug: z.string(),
    url: z.url(),
    /** Product count that the shop reports for the category. */
    count: z.number().int(),
  }),
  products: z.array(GroundTruthProductSchema),
  /** The HTML category listing pages in order, with their product links in page order. */
  listing: z.array(
    z.object({
      page: z.number().int().positive(),
      url: z.url(),
      productUrls: z.array(z.url()),
    }),
  ),
  /** Items the API returned for the category filter but that the listing pages do not show. */
  excluded: z.array(
    z.object({
      id: z.number().int(),
      title: z.string(),
      url: z.string(),
      categories: z.array(z.string()),
      reason: z.string(),
    }),
  ),
});
export type GroundTruth = z.infer<typeof GroundTruthSchema>;

// ---------------------------------------------------------------------------
// Store API shapes (only the fields we use)

const StoreCategorySchema = z.object({
  id: z.number().int(),
  name: z.string(),
  slug: z.string(),
  parent: z.number().int(),
  count: z.number().int(),
  permalink: z.url(),
});

const MinorUnitAmount = z.string().regex(/^\d*$/, "integer amount in minor units");

const StoreProductSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  type: z.string(),
  permalink: z.url(),
  price_html: z.string(),
  is_in_stock: z.boolean(),
  is_on_backorder: z.boolean(),
  categories: z.array(z.object({ id: z.number().int(), name: z.string() })),
  prices: z.object({
    price: MinorUnitAmount,
    regular_price: MinorUnitAmount,
    currency_code: z.string(),
    currency_minor_unit: z.number().int().nonnegative(),
    price_range: z.object({ min_amount: MinorUnitAmount, max_amount: MinorUnitAmount }).nullable(),
  }),
});
type StoreProduct = z.infer<typeof StoreProductSchema>;

// ---------------------------------------------------------------------------
// HTTP, rate-limited

let lastRequestAt = Number.NEGATIVE_INFINITY;

async function politeGet(url: URL, accept: string): Promise<Response> {
  const wait = lastRequestAt + MIN_REQUEST_INTERVAL_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastRequestAt = Date.now();

  const res = await fetch(url, { headers: { Accept: accept, "User-Agent": USER_AGENT } });
  if (!res.ok) throw new Error(`GET ${url.href} failed: HTTP ${res.status}`);
  return res;
}

async function getJson(url: URL): Promise<{ body: unknown; totalPages: number }> {
  const res = await politeGet(url, "application/json");
  const totalPages = Number(res.headers.get("x-wp-totalpages") ?? "1");
  return { body: await res.json(), totalPages: Number.isFinite(totalPages) ? totalPages : 1 };
}

async function getAllPages<T>(
  path: string,
  params: Record<string, string>,
  itemSchema: z.ZodType<T>,
): Promise<T[]> {
  const items: T[] = [];
  let totalPages = 1;
  for (let page = 1; page <= totalPages; page++) {
    const url = new URL(`${STORE_API}${path}`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    url.searchParams.set("per_page", String(PER_PAGE));
    url.searchParams.set("page", String(page));

    const res = await getJson(url);
    totalPages = res.totalPages;
    items.push(...z.array(itemSchema).parse(res.body));
  }
  return items;
}

// ---------------------------------------------------------------------------
// HTML category listing

interface Anchor {
  href: string;
  classes: string[];
}

function anchors(html: string, base: string): Anchor[] {
  return [...html.matchAll(/<a\s[^>]*>/gi)].flatMap(([tag]) => {
    const href = /\shref="([^"]*)"/i.exec(tag)?.[1];
    if (href === undefined) return [];
    const classes = (/\sclass="([^"]*)"/i.exec(tag)?.[1] ?? "").split(/\s+/).filter(Boolean);
    return [{ href: new URL(decodeHTML(href), base).href, classes }];
  });
}

/**
 * Follows the "next" link from the first listing page and records the product links
 * of the WooCommerce product loop on each page, in page order.
 */
async function listingPages(categoryUrl: string): Promise<GroundTruth["listing"]> {
  const pages: GroundTruth["listing"] = [];
  let next: string | undefined = categoryUrl;
  while (next !== undefined) {
    if (pages.length >= MAX_LISTING_PAGES) throw new Error(`More than ${MAX_LISTING_PAGES} listing pages.`);
    const url: string = next;
    const html = await (await politeGet(new URL(url), "text/html")).text();
    const links = anchors(html, url);
    const productUrls = [
      ...new Set(links.filter((a) => a.classes.includes("woocommerce-LoopProduct-link")).map((a) => a.href)),
    ];
    pages.push({ page: pages.length + 1, url, productUrls });

    next = links.find((a) => a.classes.includes("next") && a.classes.some((c) => c.startsWith("page-number")))?.href;
    if (next !== undefined && pages.some((p) => p.url === next)) throw new Error(`Listing pagination loops at ${next}.`);
  }
  return pages;
}

// ---------------------------------------------------------------------------
// Conversion

function fromMinorUnits(amount: string, minorUnit: number): number {
  return Number(amount) / 10 ** minorUnit;
}

function htmlToText(html: string): string {
  return decodeHTML(html.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function toAvailability(p: StoreProduct): Availability {
  if (p.is_on_backorder) return "backorder";
  return p.is_in_stock ? "in_stock" : "out_of_stock";
}

function toGroundTruthProduct(p: StoreProduct): GroundTruthProduct {
  const { prices } = p;
  const minor = prices.currency_minor_unit;
  // The shop shows no price when price_html is empty (e.g. a variable product with no
  // purchasable variation). The Store API then still reports "0", so trust price_html.
  const hasPrice = htmlToText(p.price_html) !== "" && prices.price !== "";

  const range = prices.price_range;
  const hasRange = range !== null && range.min_amount !== range.max_amount;

  return GroundTruthProductSchema.parse({
    id: p.id,
    type: p.type,
    title: htmlToText(p.name),
    price: hasPrice ? fromMinorUnits(prices.price, minor) : null,
    currency: hasPrice ? prices.currency_code : null,
    availability: toAvailability(p),
    url: p.permalink,
    priceMax: hasPrice && hasRange ? fromMinorUnits(range.max_amount, minor) : null,
    regularPrice: hasPrice && prices.regular_price !== "" ? fromMinorUnits(prices.regular_price, minor) : null,
  });
}

// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const categories = await getAllPages("/products/categories", {}, StoreCategorySchema);
  const root = categories.find((c) => c.slug === CATEGORY_SLUG);
  if (!root) throw new Error(`Category with slug "${CATEGORY_SLUG}" not found in the Store API.`);
  console.log(`Category "${root.name}": id ${root.id}, count ${root.count}, ${root.permalink}`);

  const storeProducts = await getAllPages("/products", { category: String(root.id) }, StoreProductSchema);
  const listing = await listingPages(root.permalink);

  // The category is what its listing pages show; the Store API gives the field values.
  // The two differ: ?category= also returns products that the listing hides (out of stock),
  // and the listing can show products whose API categories are outside the category tree.
  const listed = new Map<string, { url: string; position: number }>();
  for (const page of listing) {
    for (const url of page.productUrls) {
      const key = normalizeUrl(url);
      if (listed.has(key)) console.warn(`WARNING: ${url} is on more than one listing page.`);
      else listed.set(key, { url, position: listed.size });
    }
  }

  const products: GroundTruthProduct[] = [];
  const excluded: GroundTruth["excluded"] = [];
  const seen = new Set<number>();
  for (const p of storeProducts) {
    if (seen.has(p.id)) continue; // pages can overlap if the catalogue changes during the run
    seen.add(p.id);
    if (listed.has(normalizeUrl(p.permalink))) {
      products.push(toGroundTruthProduct(p));
    } else {
      excluded.push({
        id: p.id,
        title: htmlToText(p.name),
        url: p.permalink,
        categories: p.categories.map((c) => `${c.name} (${c.id})`),
        reason:
          `Returned for ?category=${root.id}, but not on the category listing pages` +
          `${p.is_in_stock ? "" : " (out of stock)"}.`,
      });
    }
  }
  const position = (p: GroundTruthProduct) => listed.get(normalizeUrl(p.url))?.position ?? Number.MAX_SAFE_INTEGER;
  products.sort((a, b) => position(a) - position(b)); // listing order
  const keptKeys = new Set(products.map((p) => normalizeUrl(p.url)));
  const notInApi = [...listed].filter(([key]) => !keptKeys.has(key)).map(([, l]) => l.url);

  const groundTruth = GroundTruthSchema.parse({
    source: `${STORE_API}/products?category=${root.id}`,
    fetchedAt: new Date().toISOString(),
    category: {
      id: root.id,
      name: root.name,
      slug: root.slug,
      url: root.permalink,
      count: root.count,
    },
    products,
    listing,
    excluded,
  } satisfies GroundTruth);

  await mkdir(new URL(".", GROUNDTRUTH_PATH), { recursive: true });
  await writeFile(GROUNDTRUTH_PATH, `${JSON.stringify(groundTruth, null, 2)}\n`);

  const count = (pred: (p: GroundTruthProduct) => boolean) => products.filter(pred).length;
  console.log(
    `API returned ${storeProducts.length} items. Listing shows ${listed.size} on ${listing.length} pages ` +
      `(${listing.map((p) => p.productUrls.length).join(", ")}). Kept ${products.length}, excluded ${excluded.length}.`,
  );
  for (const e of excluded) console.log(`  excluded: ${e.id} "${e.title}" [${e.categories.join(", ")}]: ${e.reason}`);
  for (const url of notInApi) {
    console.warn(`WARNING: the listing shows ${url}, but the Store API did not return it for ?category=${root.id}.`);
  }
  console.log(
    `In stock ${count((p) => p.availability === "in_stock")}, out of stock ${count((p) => p.availability === "out_of_stock")}, ` +
      `no price ${count((p) => p.price === null)}, price range ${count((p) => p.priceMax !== null)}, ` +
      `on sale ${count((p) => p.regularPrice !== null && p.price !== null && p.regularPrice > p.price)}.`,
  );
  if (products.length !== root.count) {
    console.warn(`WARNING: kept ${products.length} products, but the shop reports ${root.count} for the category.`);
  }
  console.log(`Wrote ${fileURLToPath(GROUNDTRUTH_PATH)}`);
}

runMain(import.meta.url, main);
