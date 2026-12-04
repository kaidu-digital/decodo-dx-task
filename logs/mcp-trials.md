# MCP trials (path 3): measured results

Task: listing page 1 of https://1dronas.lt/produkto-kategorija/orlaiviai/ (20 products), same prompt for every provider, Claude Code with Opus 5.5, auto permission mode, Bash, WebFetch and WebSearch denied. Numbers come from each session's JSONL transcript (raw transcripts are private and not part of the deliverable). One run per provider (n=1): agent behaviour varies between runs.

| Metric | Decodo | Firecrawl | Zyte |
| --- | --- | --- | --- |
| Run (UTC, 2026-12-04) | 00:35 | 01:23 | 01:38 |
| Turn duration | 74.4 s | 74.6 s | 115.3 s |
| Accuracy vs ground truth (page 1) | 20/20 products, all fields correct | 20/20 products, all fields correct | 20/20 products, all fields correct |
| Provider tool calls | 2 (`scrape_as_markdown`, `screenshot`) | 3 (`firecrawl_scrape` x3: Markdown, HTML with selector `ul.products` (empty), HTML with `.products, .product`) | 5 (`user_info`; `extract_from_browser` productList (failed); `fetch_http` raw HTML; `extract_from_http` productList; `fetch_http` Markdown) |
| Other tool calls | ToolSearch 1, Read 1, Write 1 | Grep 3, Write 1 | ToolSearch 2, Grep 14, Write 1 |
| Model requests | 6 | 7 | 18 |
| Output tokens | 4,722 | 6,801 | 9,993 |
| Context at first request (baseline) | 41,473 | 51,912 | 42,405 |
| Context at last request | 82,052 | 79,714 | 111,509 |
| Context added during the run | 40,579 | 27,802 | 69,104 |
| Cache reads, whole run | 304,583 | 406,166 | 1,428,653 |
| Page as Markdown (characters returned) | 52,002 (over the limit, saved to a file) | 22,902 (`onlyMainContent: true`) | 20,973 (default) |

Notes:
- All three products.json files are byte-identical. Every server handed page content to the agent and Claude did or checked the extraction, so accuracy here measures the model, not the provider. The providers differ in time, steps and tokens.
- Decodo: `scrape_as_markdown` returned 52,002 characters (the whole page, menus included). That is over Claude Code's limit for one MCP result, so Claude Code saved it to a file and the agent needed an extra Read step to load it. The agent passed `tokenLimit: 200000`; no option to trim the page was used. The agent also took a screenshot to look for stock labels (the screenshot result was a JPEG image). The 52,002 figure is Claude Code's own count of the JSON-wrapped result, so the Markdown text itself is slightly shorter.
- Firecrawl: the first call asked for Markdown with `onlyMainContent: true` (22,902 characters). Markdown had no stock status, so the agent asked for HTML. The first selector returned an empty page; the second returned 86.1 KB, which Claude Code saved to a file, and the agent searched it with Grep for `instock` classes. The agent set `maxAge: 0`, so results are live fetches, not cache.
- Zyte: the agent first called `user_info` to get the organization ID and passed `organizationId` on every later call.
- Zyte: `extract_from_browser` (productList) failed: "Zyte API could not get a ban-free response in a reasonable time" (error type `/download/temporary-error`). The agent did not retry it. In the same step it fetched the raw HTML with `fetch_http` (625,223 characters, over the limit, saved to a file).
- Zyte: `extract_from_http` (productList) worked. Score of this AI extraction alone, before the agent's corrections: URL 20/20, title 20/20, currency 20/20, price 16/20, availability 0/20.
  - Availability: Zyte's product-list item schema (ProductFromList) has no availability field. Availability exists only on the single-product types (product, productVariant).
  - Price: the 4 wrong prices are the 4 variable products with a price range on the card. Zyte put the top of the range in `price` and the bottom in `regularPrice`. Zyte's schema docs say `regularPrice` should always be higher than `price`, so these 4 items break Zyte's own rule. The 2 sale prices were correct.
- Zyte: because the extraction had gaps, the agent checked every field in the raw HTML with 14 Grep calls before it wrote the file. This is why the Zyte run took 18 model requests, 115 s and about 69K tokens of added context.
- Baselines differ (41.5K, 51.9K and 42.4K tokens) because the loaded tool definitions and connector instructions differ between sessions. Compare "context added during the run" rather than totals.
- Session isolation: the Firecrawl session loaded the claude.ai connectors Claude Docs and easel (they do not scrape). The Zyte session also listed a claude.ai Firecrawl connector, but it was not signed in and exposed only `authenticate` and `complete_authentication`; the agent did not call it.
