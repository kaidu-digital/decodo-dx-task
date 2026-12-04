# decodo-dx-task

Full project plan (brief, test paths, metrics, and the steps with who does each one): [docs/spec.md](docs/spec.md).

## Goal

Compare three scraping providers on product data extraction from one shop category:

- Decodo Web Data API
- Firecrawl
- Zyte API

Target: 1dronas.lt (WooCommerce, Lithuanian, EUR), category **Orlaiviai**,
<https://1dronas.lt/produkto-kategorija/orlaiviai/>, 69 products.
Fields per product: `title`, `price`, `currency`, `availability`, `url`.

Compare on: field accuracy against the ground truth, coverage (missing / extra products),
time per URL, credits or cost used, and developer experience.

## Rules

- **API keys** are only in `.env` (git-ignored; template in `.env.example`).
  Read them with `requireKey()` from `src/env.ts`.
  **Never log, print or write a key value**: not in console output, error messages, run files,
  examples or commit messages. Do not `cat` or echo `.env`.
  Send keys in headers, not in URLs, when the provider allows it.
- **Secrets in saved or logged data** (`src/secrets.ts`): `sanitize()` strips `Authorization` and
  `Proxy-Authorization` headers by name (object keys, `{ name, value }` lists, `[name, value]`
  tuples, `Headers`, and `Authorization: <scheme> <token>` in text). Then it replaces any key value
  that is left, also as Base64 of `key`, `key:` (Zyte Basic auth) and `:key`.
  `scrape()` sanitises raw responses and errors when it captures them; `saveRun()` and `evaluate`
  write through `safeJson()`. For console output of provider data, use `safeLog()` / `safeError()`,
  never plain `console.log`. Keep `npm test` green when you change this.
- **Do not call a scraping provider** unless the user asks for that run. Each call costs credits.
  `npm run scrape -- <provider> --dry-run` is free.
- **Requests to 1dronas.lt**: at most 1 per second, direct (Store API, pages) or through a
  provider. `scrape()` waits at least 1 s between URL starts.
- **Runners**: the user implements each provider runner from its docs. Do not fill in the stubs
  unless the user asks.
- **Path 3 (MCP) trials** run in `~/Projects/Personal/decodo-mcp-trials/{decodo,firecrawl,zyte}/`,
  outside this repo, so they do not load this file. Never put a CLAUDE.md, notes, hints or data
  from this repo in those folders.

## Commands

```bash
npm run groundtruth                          # rebuild data/groundtruth.json (6 requests to the shop)
npm run scrape -- <provider> --dry-run       # list the URLs; no provider call
npm run scrape -- <provider> [--target products|listing] [--limit N]
npm run evaluate -- data/runs/<file>.json    # writes data/evals/<file>.eval.json
npm run evaluate -- data/runs/<file>.json --listing-page 1   # score listing page 1 only (20 products)
npm test                                     # secrets tests
npm run typecheck
```

`scrape` targets: `products` = the 69 product pages from the ground truth (default);
`listing` = the 4 category listing pages (`listing` in the ground truth). `--limit N` = debug subset of product pages, edge cases
first; it depends on the current ground truth, so compare providers on full runs only.

Node 24 or later runs the `.ts` files directly (type stripping). There is no build step.
Imports use `.ts` extensions. Use only erasable TypeScript syntax: no `enum`, no `namespace`,
no constructor parameter properties. Scripts start through `runMain()` from `src/cli.ts`
(not `import.meta.main`, which early Node 24 releases do not have).

## Layout

| Path | Content |
| --- | --- |
| `src/schema.ts` | `ProductSchema`: the contract for every runner. Also JSON Schema forms for LLM extraction. |
| `src/groundtruth.ts` | Ground truth builder and `GroundTruthSchema`. |
| `src/url.ts` | `SHOP_ORIGIN`, `normalizeUrl()` (the product match key). |
| `src/runners/types.ts` | `ProviderRunner`, `RunnerOutput`, `ScrapeResultSchema` (= run file format). |
| `src/runners/index.ts` | `scrape(provider, urls, options?)` and `saveRun(result)`. |
| `src/runners/{decodo,firecrawl,zyte}.ts` | Stubs. |
| `src/run.ts` | CLI: one provider, full or debug run, saves to `data/runs/`. |
| `src/evaluate.ts` | Field-by-field evaluation (skeleton). Reads api and mcp run files. |
| `src/env.ts` | `.env` loading (lazy), `requireKey()`, `keyValues()`. |
| `src/secrets.ts`, `src/secrets.test.ts` | `sanitize()`, `redactText()`, `safeJson()`, `safeLog()`, and their tests. |
| `src/cli.ts` | `runMain()`: start a script, log errors without secrets. |
| `data/groundtruth.json` | Ground truth. |
| `data/runs/`, `data/evals/` | Run files and evaluation reports. |

`scrape()` runs URLs one at a time, at most one per second, so per-URL timings are comparable.
It validates each product against `ProductSchema`; items that fail go to `invalid` with the Zod
issues. A runner throws on failure; if a failed call still used credits, it returns `error`
together with `usage`.

Run files: `data/runs/<provider>-<path>-<timestamp>.json`, `path` = `api` | `mcp`.
- `api`: the full `ScrapeResult` from `npm run scrape` (has `path: "api"`).
- `mcp`: the final JSON of a path 3 session, saved as it is (a product array or
  `{ "products": [...] }`). `evaluate` takes provider and path from the file name and the run
  time from the file date. Timing and usage come from the session transcript.

## Ground truth facts (checked 2026-12-04)

- Store API: `https://1dronas.lt/wp-json/wc/store/v1`. Public, no key.
- Category ID **104** (slug `orlaiviai`), found through `/products/categories`. Sub-categories:
  105 FPV BNF dronai (109 Cinewhoop, 106 Freestyle, 107 Long Range, 471 Sport, 112 Whoop),
  63 FPV rinkiniai, 1470 Surinkimo rinkiniai.
- **The listing pages decide which products are in the category**; the Store API gives the field
  values. The builder follows the "next" link from page 1 and reads the product loop links
  (`a.woocommerce-LoopProduct-link`) on each page. Products are stored in listing order.
- HTML category listing: 4 pages (20, 20, 20, 9), 69 products, page text "Rodoma 1–20 iš 69":
  `/produkto-kategorija/orlaiviai/` and `/produkto-kategorija/orlaiviai/page/2/` to `/page/4/`.
- `/products?category=104` returns **70** items. They differ from the listing in both directions:
  - ID 6586 (BetaFPV Air65, Whoop, out of stock, no price) is in the API result but not on the
    listing: the shop hides out-of-stock products. Its product page still works. Excluded.
  - ID 27633 (Gemfan D75S propellers, page 3) is on the listing, but its API categories
    (693, under 78 Propeleriai) are not in the Orlaiviai tree. Kept.
  An earlier builder used the category tree and kept 6586 instead of 27633. Both sets have 69
  products, so the count check did not catch it.
- Prices come in minor units as strings (`currency_minor_unit` = 2), so divide by 100.
  `price` is the current price (the sale price when on sale).
- Edge cases in the data at fetch time:
  - 4 variable products with a price range (the page shows "€589,99 – €679,99"):
    `price` = lowest, `priceMax` = highest. All 4 are on listing page 1.
  - 6 products on sale (the page shows the old and the new price): `price` = new,
    `regularPrice` = old. 2 are on listing page 1.
  - All 69 listed products are in stock, so `availability` does not separate the providers.
  - No product has an empty price now. If one does, `price` and `currency` are `null`
    (`price_html` empty; the API then says `"0"`).
  - Product names in the API contain HTML entities (`&#8211;`); the builder decodes them.
- Availability text on the site: "Turime" = `in_stock`, "Neturime" = `out_of_stock`.
  Runners map to `in_stock | out_of_stock | backorder`.
- Prices and stock change. Rebuild the ground truth close to each provider run.
  `evaluate` prints the ground-truth age at run start.

## Evaluation (skeleton)

- Products are matched by normalised URL (host + path, lower case, no `www`, no query or hash,
  trailing slash). So `url` accuracy is the same as coverage.
- A product's record from its own product page wins over records from other pages (listing,
  related products). Otherwise the first record wins; the rest count as duplicates.
- Scope: a run of product pages only is scored on the products it requested (so `--limit` runs
  are not penalised for the rest). Listing runs and mcp output are scored on all 69.
  `--listing-page N` scores only the products on listing page N (from `listing` in the ground
  truth) and writes `<file>.listing-page-N.eval.json`.
- `extra` = products not in the category. `outOfScope` = products in the category but outside the
  scope (another listing page, related products). Neither is scored.
- Fields are compared exactly after light normalisation. Price tolerance is 0.005.
- Price mismatches get a hint when the run took the top of a range or the price before sale.
- Open TODOs in `src/evaluate.ts`: title rules (case, dashes, truncation), whether the top of a
  price range counts as correct, and title-based matching when a provider gives no URL.
