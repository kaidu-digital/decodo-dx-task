# API runs (path 2): summary and conclusions

Runs on 2026-12-04, 02:43 to 02:48 UTC, one run per provider. Task: the 4 Orlaiviai listing
pages (69 products) with `npm run scrape -- <provider>`. Each runner uses plain `fetch`, one
request per URL, no retries, and a 120 s timeout. Scores come from `npm run evaluate`.

- Details for each provider (docs, errors, gaps): [api-friction.md](api-friction.md)
- All runs in one table, MCP included (generated): [results.md](results.md)
- MCP trials (path 3): [mcp-trials.md](mcp-trials.md)

## Results: whole category (69 products)

| Provider | Products found | All fields correct | Title | Price | Currency | Availability | URL | Total time | Mean per URL | Slowest URL | Usage |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Decodo | 69/69 | 69/69 | 100% | 100% | 100% | 100% | 100% | 11.5 s | 2.9 s | 5.6 s | $0.004 (calculated from the Billing page) |
| Firecrawl | 69/69 | 67/69 | 97.1% | 100% | 100% | 100% | 100% | 93.7 s | 23.4 s | 29.7 s | 20 credits (reported) |
| Zyte | 49/69 | 0/69 | 71.0% | 65.2% | 71.0% | 0% | 71.0% | 16.4 s | 4.1 s | 9.9 s | not reported |

## Results: listing page 1 (20 products, page-1 URL only)

| Provider | Products found | All fields correct | Title | Price | Availability | Time | Usage |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Decodo | 20/20 | 20/20 | 100% | 100% | 100% | 2.0 s | $0.001 |
| Firecrawl | 20/20 | 18/20 | 90% | 100% | 100% | 22.5 s | 5 credits |
| Zyte | 20/20 | 0/20 | 100% | 80% | 0% | 9.9 s | not reported |

Files:

| Provider | Run file | Eval files |
| --- | --- | --- |
| Decodo | [decodo-api-2026-12-04T02-43-39-612Z.json](../data/runs/decodo-api-2026-12-04T02-43-39-612Z.json) | [whole category](../data/evals/decodo-api-2026-12-04T02-43-39-612Z.eval.json), [page 1](../data/evals/decodo-api-2026-12-04T02-43-39-612Z.listing-page-1.eval.json) |
| Firecrawl | [firecrawl-api-2026-12-04T02-45-16-090Z.json](../data/runs/firecrawl-api-2026-12-04T02-45-16-090Z.json) | [whole category](../data/evals/firecrawl-api-2026-12-04T02-45-16-090Z.eval.json), [page 1](../data/evals/firecrawl-api-2026-12-04T02-45-16-090Z.listing-page-1.eval.json) |
| Zyte | [zyte-api-2026-12-04T02-47-39-868Z.json](../data/runs/zyte-api-2026-12-04T02-47-39-868Z.json) | [whole category](../data/evals/zyte-api-2026-12-04T02-47-39-868Z.eval.json), [page 1](../data/evals/zyte-api-2026-12-04T02-47-39-868Z.listing-page-1.eval.json) |

## Conclusions

1. **Decodo's 100% measures our parser, not Decodo.** Decodo has no structured extraction for
   sites outside its target templates, so the runner gets the HTML and parses the WooCommerce
   cards in our own code (`src/runners/decodo-parse.ts`, about 90 code lines, plus 43 in
   `decodo.ts`). What Decodo itself showed: complete HTML on all 4 pages, fast (mean 2.9 s per
   page), at the lowest cost. The extraction work, and its upkeep when the site changes, stay
   with the developer.
2. **Firecrawl is the only provider that returned data in our schema and followed our rules.**
   All prices are right, including the 4 price ranges and the 6 sale prices. Its only errors:
   in 2 titles the LLM changed the en dash "–" to a hyphen "-". The cost of the LLM step is
   time and credits: about 8x slower per page than Decodo (23.4 s against 2.9 s) and 5 credits
   per page.
3. **Zyte's product-list extraction does not fit this task.**
   - Its product-list item schema has no availability field, so availability is never returned.
   - On all 4 price ranges it put the top of the range in `price` and the bottom in
     `regularPrice`, which breaks its own definition of `regularPrice`.
   - Listing page 3 failed with HTTP 520 "Website Ban" after 1.8 s. The docs leave ban retries
     to the client, and there is no Node SDK to do them, so 20 products are missing.
   - Title, URL and currency were correct on every page that worked.
4. **Only Firecrawl reports usage in the response.** Decodo's cost comes from its Billing page.
   Zyte's cost cannot be known from the API, because the price depends on a site tier that
   Zyte does not report.
5. **Each provider needed 1 attempt for the first successful call.** No auth or request-format
   errors happened. The friction came from the docs (see `api-friction.md`), not from failed calls.
6. **Path 2 and path 3 differ.** In the MCP trials, all three providers got 20/20 on page 1,
   because Claude did the extraction from the page content. Through the API, the provider (or
   our parser) does it, and the scores differ.

## Method notes

- **Ground truth.** It was rebuilt at 02:43:14 UTC, just before the runs. I compared it with
  the 00:18 build that the MCP trials used: no product, title, price, stock state or listing
  order changed. So the API and MCP scores use the same ground truth.
- **Check calls.** Before each full run, one live call for listing page 1 checked the request.
  These calls went through `scrape()` from a scratch script, and they are not in `data/runs/`.
  Each one worked at the first attempt. Their cost is not in the tables above: Decodo $0.001,
  Firecrawl 5 credits, Zyte 1 request (cost not reported).
- **Availability.** All 69 listed products are in stock (the shop hides out-of-stock products).
  So availability shows only whether a provider returns the field, not whether it reads it
  correctly.
- **Scoring rules.** Titles must be exact after entity decoding and whitespace collapsing.
  For a price range only the lowest price is correct. A field the provider did not return
  (`null`) counts as missing. Products are matched by URL only.
- **One run per provider (n=1).** Times, and the Zyte ban on page 3, can be different in
  another run.
