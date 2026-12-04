# API friction log (path 2: docs + plain fetch runner)

One section per provider, in run order. Task: the 4 Orlaiviai listing pages
(`npm run scrape -- <provider>`, 69 products), scored with `npm run evaluate` on the whole
category and on listing page 1. Runners use plain `fetch`, no SDK, one request per URL, no
retries, 120 s timeout. Before each full run, one live call for listing page 1 checked the
request (counted below as "attempts until the first successful call"). No keys, request
headers or full requests are in this log.

## Decodo (2026-12-04, first call 02:43 UTC, full run 02:43 UTC)

**Endpoint:** `POST https://data.decodo.com/v1/scrape`, body `{ "url": ... }` (default settings:
premium proxy pool, no JavaScript rendering). Auth: `Authorization: Bearer <key>`.

**Doc pages used**
- https://help.decodo.com/llms.txt
- https://help.decodo.com/docs/web-data-api-introduction.md
- https://help.decodo.com/docs/web-data-api-scrape-quick-start.md
- https://help.decodo.com/docs/web-data-api-scrape-real-time-requests.md
- https://help.decodo.com/docs/web-data-api-scrape-parameters.md
- https://help.decodo.com/docs/web-data-api-response-codes.md
- https://help.decodo.com/docs/web-data-api-billing.md
- https://help.decodo.com/docs/trials.md
- https://help.decodo.com/docs/for-agents.md
- https://help.decodo.com/docs/typescript-sdk.md (SDK exists: `@decodo/sdk-ts`; not used)

**Attempts until the first successful call:** 1. No errors in the first call or the full run.

**Result:** 4/4 URLs ok, 69/69 products, all fields correct (whole category and page 1).
1.9 to 5.6 s per page (mean 2.9 s, total 11.5 s). Cost $0.004 (computed, see below).
Run file: `data/runs/decodo-api-2026-12-04T02-43-39-612Z.json` (2.5 MB: it keeps the raw HTML).

**Errors:** none.

**What the docs left out or got wrong**
- No structured output for this site. `parse` works only for target templates, so the runner
  asks for HTML and parses the WooCommerce cards in our own code (`src/runners/decodo-parse.ts`,
  about 90 code lines, plus 43 in `decodo.ts`). Decodo's accuracy here measures our parser.
- The response reports no usage: no credits, no cost, no request count. Cost comes from the
  Billing page.
- Free plan size is unclear. The Trials page says the free plan has "up to 10K requests per
  month". The Billing page gives the free plan rate as $0.50 per 1K (standard pool) and $1.00
  per 1K (premium pool), and the default pool is premium. 10K requests fits only the standard
  rate; the docs do not say how many default (premium) requests the free plan gives.
- The default proxy pool is premium, which costs 2x the standard pool. The parameters page
  says standard "handles simple pages", but the default is the expensive one.
- Response codes: 4xx responses are billed "if response is not empty". The docs do not say
  what "not empty" means.
- No cache parameter is documented, and no page says whether results can come from a cache.
- The quick start warns that the dashboard playground sends `"headless": "html"` by default
  and a plain API request does not, so the same request can return less content from the API.
  Good warning, but it means the playground and the API have different defaults.

**What I had to guess**
- The free plan cost per request: $0.001 (Billing page, Free column, premium proxy, no JS).
- That an HTTP 200 whose `results[0].status_code` is not 200 is still billed (the docs bill
  every 200). The runner reports it as an error with the cost. It did not happen in this run.
- That a live fetch is the default, because there is no cache option.

## Firecrawl (2026-12-04, first call 02:44 UTC, full run 02:45 UTC)

**Endpoint:** `POST https://api.firecrawl.dev/v2/scrape`, body `{ url, formats: [{ type: "json",
schema: productListJsonSchema, prompt }], maxAge: 0 }`. Auth: `Authorization: Bearer <key>`.
The prompt gives the field rules (full name, absolute URL, number in major units, sale = new
price, range = lowest, no price = null, ISO 4217 code, the three availability values).

**Doc pages used**
- https://docs.firecrawl.dev/llms.txt (an index of further index files) and https://www.firecrawl.dev/llms.txt (the useful one: endpoints, credits, SDKs)
- https://docs.firecrawl.dev/features/scrape.md (JSON format, caching and `maxAge`, credit costs)
- https://docs.firecrawl.dev/features/llm-extract.md (v2 format object with `schema` and `prompt`)
- https://docs.firecrawl.dev/api-reference/endpoint/scrape.md (request and response schema)
- Official Node SDK exists: `firecrawl` on npm (https://docs.firecrawl.dev/sdks/overview.md); not used.

**Attempts until the first successful call:** 1. No errors in the first call or the full run.

**Result:** 4/4 URLs ok, 69/69 products, 67/69 with all fields correct. The 2 wrong fields are
titles: the LLM wrote a hyphen "-" where the page has an en dash "–" (both "BETAFPV Meteor65/75
Pro II – FPV drono surinkimo rinkinys (Developer Kit)"). Prices, including the 4 ranges and 6
sales, are all correct. 14.8 to 29.7 s per page (mean 23.4 s, total 93.7 s). 20 credits
(5 per page, as reported). Run file: `data/runs/firecrawl-api-2026-12-04T02-45-16-090Z.json`.

**Errors:** none.

**What the docs left out or got wrong**
- The response has `data.metadata.creditsUsed` (5 per page here), but the API reference's
  response schema does not list it. I found it only in the first live response.
- Two llms.txt files with different content: `docs.firecrawl.dev/llms.txt` lists only index
  files (253 pages, several languages); `www.firecrawl.dev/llms.txt` has the facts a developer
  needs (credits, SDKs, endpoints).
- The cache is on by default: without `maxAge`, a scrape can return a copy up to 2 days old.
  The docs explain it well, but a price-monitoring user who does not read the caching section
  gets stale prices with no warning in the response.
- The docs say to give "a JSON schema (using OpenAI's format)" but do not say which JSON Schema
  keywords are supported. Our schema has `$schema`, `pattern`, `format: "uri"` and
  `additionalProperties: false`. It was accepted, but I cannot tell if the constraints were used.
- The server-side `timeout` default is 60 s. Pages took up to 30 s here, so a heavier page or
  a slower moment can hit it.
- No USD price for the free plan (1,000 credits a month at no charge), so the runner reports
  `costUsd: null`. For reference only: Hobby is $19 for 5,000 credits ($0.0038 per credit),
  so this run would be about $0.08 at that list price.

**What I had to guess**
- Whether `prompt` is still used when a `schema` is given (the reference calls it "optional
  ... to help guide extraction when a schema is present").
- Whether `maxAge: 0` costs more. The docs say only that cached results "still cost 1 credit
  per page"; the reported 5 credits per page match the JSON-mode price.

## Zyte (2026-12-04, first call 02:47 UTC, full run 02:47 UTC)

**Endpoint:** `POST https://api.zyte.com/v1/extract`, body `{ url, productList: true,
extractFrom: "httpResponseBody" }`. Auth: Basic, the API key as the user name and an empty password.

**Doc pages used**
- https://docs.zyte.com/llms.txt
- https://docs.zyte.com/zyte-api/get-started.md
- https://docs.zyte.com/zyte-api/usage/extract/index.md (endpoint, Basic auth, extraction source)
- https://docs.zyte.com/zyte-api/usage/reference.md (request fields, `ProductList` response schema)
- https://docs.zyte.com/zyte-api/usage/errors.md (error types, ban handling)
- https://docs.zyte.com/zyte-api/pricing.md
- No official Node SDK: the docs list a Python client (`python-zyte-api`), a CLI and a Scrapy plugin.

**Attempts until the first successful call:** 1 (listing page 1, 2.8 s).

**Result:** 3/4 URLs ok, 49/69 products, 0/69 with all fields correct (availability is never
returned). Page 1: 20/20 products, title, URL and currency 20/20, price 16/20.
1.7 to 9.9 s per URL (mean 4.1 s, total 16.4 s). Cost: not reported (see below).
Run file: `data/runs/zyte-api-2026-12-04T02-47-39-868Z.json`.

**Errors**
- Listing page 3 (`/page/3/`), full run, 02:47 UTC: HTTP 520,
  `{"type":"/download/temporary-error","title":"Website Ban","status":520,"detail":"Zyte API could not get a ban-free response in a reasonable time. ..."}`,
  after 1.8 s. Not retried (one request per URL, a failure is a result). The other 3 pages
  and the first call worked. The 20 products of page 3 count as missing.

**Accuracy findings**
- Price ranges: on all 4 variable products with a range, Zyte put the top of the range in
  `price` and the bottom in `regularPrice` (for example VERTEX 5: price 679.99, regularPrice
  589.99). The reference defines `regularPrice` as "the price before any discount", so these
  items break Zyte's own schema. Sale items were right (price = new, regularPrice = old).
  The runner keeps Zyte's `price` field, so the 4 range prices are wrong.
- Availability: the product-list item schema has no availability field (only `product` has
  one), so availability is null for every product and counts as missing.

**What the docs left out or got wrong**
- Two pages disagree on how to set the extraction source. The extraction page says to use the
  per-type option (`productOptions.extractFrom`); the reference calls the per-type option an
  override and says the top-level `extractFrom` "is recommended". I used the top-level field.
- The default source for AI extraction is `browserHtml` (browser rendering). In the MCP trial,
  browser mode failed with the same ban error; HTTP mode had to be chosen explicitly.
- Ban handling is left to the client: the errors page says to "automatically retry" ban
  responses, and the official Python client retries up to 3 times. With no Node SDK, a Node
  developer must write the retry logic. The 520 came after 1.8 s, which does not match "in a
  reasonable time".
- No cost in the response. The price per request depends on a website tier that Zyte assigns
  and does not report; the pricing page points to a cost estimator and to zyte.com/pricing.
  The free credit is $5 for the first month, not a price per request, so the runner reports
  `costUsd: null`. Unsuccessful responses (the 520) are free.
- The missing availability field on product-list items is visible only in the reference's
  `ProductList` schema; the extraction overview does not mention it.

**What I had to guess**
- Top-level `extractFrom` instead of `productListOptions.extractFrom` (see above).
- The cost of this run. Only the dashboard can show it.
- That there is no cache: no cache option is documented for `/v1/extract`.
