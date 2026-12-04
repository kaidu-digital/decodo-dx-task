# Decodo DX Tech Task — Project Spec

> Copy of the plan written in the Claude chat (live version: https://claude.ai/artifact/THVfV3NbzkZ7ey6V7sEAXR).
> Note for Claude Code: you handle the steps marked "Claude Code" in the Steps table. Steps marked "You" are manual, and steps marked "Claude (chat)" happen in the Claude chat, not here. Never read, print or log the API keys in `.env`.

## Goal and success criteria

Deliver a slide deck for management and a full PDF report for developers, both sent by the morning of December 4, that compare Decodo's Web Data API with Firecrawl and Zyte on the same product-extraction task, judged as a developer building with AI would judge it.

The brief requires the deck to cover:

1. Where each product did well and where you got stuck.
2. Gaps between what you expected and what you got.
3. Developer-experience friction in onboarding, docs and API usage, written as internal feedback for the product team.
4. Specific, actionable recommendations.
5. A live walkthrough of the deck and of your AI workflow.

The brief gives three evaluation criteria. Use them as the scoring axes for every tool and every path: **easy to adopt**, **well documented**, **trustworthy**.

The brief also says the most important part for them is whether you would like this work every day. Plan one short, honest reflection on that.

**Definition of done**

- [ ] The same extraction task ran on every tool, with saved output.
- [ ] Every claim in the deck links to a log entry, screenshot or data file.
- [ ] Every friction item has a severity and a proposed fix.
- [ ] Management can read the main slides in 5 minutes. Developer detail sits in the report.
- [ ] The deck lists what you would do next with more time.
- [ ] The deck and the PDF report are sent by the morning of December 4.

## Constraints

Every constraint in the brief changes a decision below, so check each one before you sign up for anything.

| Constraint from the brief | What it means for the plan |
| --- | --- |
| Free tiers only | The competitor needs a free tier big enough for the whole test. Budget requests before you start. |
| No paid accounts, no KYC | Check each sign-up flow for ID or card checks first. A KYC wall is itself a finding. |
| 4–6 focused hours, setup not counted | Time-box the work. Still log setup time: sign-up and setup *are* onboarding, the core of DX. |
| Use your normal AI tools; walk through your workflow | Keep a workflow log of prompts, agent sessions and where AI helped or failed. |
| One public e-commerce site | Public product data only. Respect robots.txt and keep request volume low. |
| Do not share the solution publicly | Private repo, private recordings, no public posts. |
| Running out of time is fine | Keep a running "what I'd do next" list. It becomes a slide. |

## Competitor choice

Decision: compare Decodo with **Firecrawl** and **Zyte**. Bright Data was dropped on December 3: its sign-up asks for a payment method to verify identity, which the brief does not allow. Record this in the report as an onboarding finding. Exa was dropped for time.

The brief asks for two tools. Present Decodo vs Firecrawl as the core comparison that answers the brief, and Zyte as an extension that shows strategic thinking. All three providers go through the same three paths.

| Competitor | Why it is in the comparison | Free tier and access | Fit to this task |
| --- | --- | --- | --- |
| [Firecrawl](https://www.firecrawl.dev/pricing) | The direct AI-native rival. Same scrape/crawl/map/search endpoint model, popular with agent builders. Decodo's own blog [analyses its pricing](https://decodo.com/blog/firecrawl-pricing). | 1,000 credits/month, no card ([billing docs](https://docs.firecrawl.dev/billing)) | Direct: scrape plus schema-based JSON extraction |
| [Zyte](https://docs.zyte.com/zyte-api/usage/extract/index.html) | The established extraction specialist (the creators of Scrapy). Its AI extraction returns product data, including price, regular price, currency and availability, from any site, and handles product and product-list pages. Official hosted MCP server with OAuth sign-in ([setup](https://mcpservers.org/servers/docs-zyte-com-zyte-web-data-mcp-html)). | $5 free credit for the first billing month ([pricing](https://docs.zyte.com/zyte-api/pricing.html)). No card asked at sign-up on December 3. | Direct: AI product extraction is built for this task |

**Excluded:** Bright Data (sign-up asks for a payment method, which conflicts with the brief), Exa (dropped for time; it is search-first and not built to scrape category pages), Oxylabs and ScrapingBee (same Source group as Decodo), and open-source tools such as Crawl4AI (no vendor onboarding to compare).

**Stop rule:** if any sign-up asks for a card or KYC, stop, log it as a finding, and do not pay. The brief forbids paid accounts and KYC.

## Target sites

Decision: the main target is **1dronas.lt**, a Lithuanian FPV drone shop. The control run uses **books.toscrape.com**.

**1dronas.lt (main target)**

- A WooCommerce shop with prices in euros and Lithuanian and English versions ([home page](https://1dronas.lt/)).
- Its [robots.txt](https://1dronas.lt/robots.txt) allows category and product pages, blocks no AI crawlers, and lists a sitemap.
- No bot challenge on the home page, and prices are in the HTML. Unblocking will not separate the tools much, so the differences will show in DX and in tricky fields.
- Tricky fields that make accuracy meaningful: sale prices next to a struck-through old price, and price ranges for products with variants.
- Be a polite guest: one category (69 products), at most 1 request per second, no add-to-cart URLs.

**Ground truth for every product, not just 10.** The shop's public WooCommerce Store API ([`/wp-json/wc/store/v1/products`](https://1dronas.lt/wp-json/wc/store/v1/products?per_page=5)) returns each product's name, price in cents, stock status and URL. Build `groundtruth.json` from it with a small script, then spot-check 5 products by hand. The API can differ from what the page shows, for example on sale prices and variants. The final builder takes category membership from the 4 listing pages and the field values from the Store API. This fixed an error in the first build: the Store API's category included one hidden out-of-stock product and missed one listed product.

**A finding to keep for the deck:** a shop with an open Store API does not need scraping at all. A tool that checked for structured sources (Store API, JSON-LD, sitemap) before scraping would be faster, cheaper and more accurate. This may become an innovation recommendation.

**Category: Orlaiviai (aircraft)**, the shop's main category ([category page](https://1dronas.lt/produkto-kategorija/orlaiviai/)). It holds 69 products on 4 listing pages of 20. Page 1 alone has 4 price ranges, 2 sale prices and 12 products with variants, so the tricky fields are well covered. The shop hides out-of-stock products, so the listing shows only products you can buy now; all 69 were in stock on December 4. Every run therefore reads listing pages only: the 4 pages for the API runs, page 1 for the MCP trials. Product pages are not opened.

Use the whole category, so nobody can say you picked easy products. Listing-only runs need just 4 requests per provider, so free credits are not a concern.

**books.toscrape.com (control, cut for time)**

- A demo store built for scraping practice: 1,000 books, 20 per page, 50 pages ([site](https://books.toscrape.com/)).
- Listings show all three target fields: title, price in pounds and availability. The Oxylabs sandbox shows no availability, so this control can score every field.
- A home advantage to disclose: toscrape.com carries Zyte's logo, Zyte's playground offers it by default, and Zyte's docs use it in their examples ([extract docs](https://docs.zyte.com/zyte-api/usage/extract/index.html)). Say this in the report. It matters little, because the control only proves the harness works.
- Availability may read "In stock" on almost every book, so that field tells you little here. The real accuracy test is 1dronas.lt.

## Accounts and setup

Sign up before the timed work starts, but record the whole sign-up on screen and log every friction point. Sign-up is onboarding, and onboarding is the main DX finding.

| Item | Decodo Web Data API | Firecrawl | Zyte |
| --- | --- | --- | --- |
| Free tier | $5 credit, up to 10K requests ([source](https://decodo.com/web-data-api)) | 1,000 credits/month ([source](https://docs.firecrawl.dev/billing)) | $5 credit for the first billing month ([source](https://docs.zyte.com/zyte-api/pricing.html)) |
| Card or KYC | No card | No card | No card asked at sign-up (December 3) |
| Auth | API key, Bearer header, `data.decodo.com/v1` ([developers page](https://decodo.com/developers)) | API key, Bearer header | API key as the Basic-auth username ([extract docs](https://docs.zyte.com/zyte-api/usage/extract/index.html)) |
| SDKs | TypeScript, Python, Go | Node.js, Python | Python client, Scrapy plugin, code examples in other languages |
| MCP | Hosted at `mcp.decodo.com/mcp`, API key ([listing](https://mcpservers.org/servers/Decodo/decodo-mcp-server)) | Firecrawl MCP server | Hosted at `mcp.zyte.com/v1/mcp`, OAuth sign-in |
| Docs for agents | [llms.txt](https://help.decodo.com/llms.txt) | [llms.txt](https://www.firecrawl.dev/llms.txt) | Markdown versions of docs pages ([example](https://docs.zyte.com/zyte-api/get-started.md)) |

**Watch for this:** Decodo's docs also describe the older Web Scraping API at `scraper-api.decodo.com/v2`, with Basic auth ([quick start](https://help.decodo.com/docs/web-scraping-api-quick-start)). Note which API each docs page sends you to. This may be your first friction item.

**Local setup**

- [ ] Private Git repo, Node.js 24+ (the project runs `.ts` files directly), TypeScript.
- [ ] `.env` with all three API keys, listed in `.gitignore`.
- [ ] Claude Code installed and signed in.
- [ ] A clean browser profile for sign-ups, so you see what a new user sees.
- [ ] Screen recorder running during every onboarding path.
- [ ] Friction log open (template in Evidence capture).

## Test plan

Run the same extraction task on every tool through three onboarding paths, and score every run against the brief's three criteria with numbers, not impressions.

**The extraction task (identical for all three tools)**

- Input: one category URL on the target site.
- Output: a JSON array with one object per product: `title`, `price`, `currency`, `availability`, `url`.
- Validation: one shared Zod schema for all tools.
- Scope: listing pages only. API runs read all 4 (69 products); MCP trials read page 1 (20 products). Product pages are not opened.

**Onboarding paths**

| Path | Who it represents | Done when |
| --- | --- | --- |
| 1. Dashboard or playground | A first visit, no code | Product data shows in the UI |
| 2. Docs quickstart + SDK script | A classic developer | The script writes valid JSON for all products |
| 3. MCP in Claude Code | An AI builder working through an agent | The agent returns valid JSON using only the tool's MCP tools |

**Depth:** all three providers run all three paths. Also record how much code each provider needed before it returned structured product data; that difference is likely one of the key findings.

**Metrics**

| Metric | Unit | Criterion |
| --- | --- | --- |
| Time to first successful call, per path | minutes | Easy to adopt |
| Steps and blockers before first success | count | Easy to adopt |
| Cost per 1,000 products at list price | USD | Easy to adopt |
| Docs pages needed, dead ends, wrong examples | count | Well documented |
| Agent tool calls and errors until valid output (path 3) | count | Well documented (for agents) |
| Valid records out of requested | % | Trustworthy |
| Field accuracy against ground truth | % per field | Trustworthy |
| Latency per page | seconds, median and slowest | Trustworthy |
| Error message quality | 1–3, with an example | Well documented, trustworthy |

**Ground truth:** build `groundtruth.json` from the shop's Store API for every product in the sample, and spot-check 5 by hand (see Target sites). Compare every tool's output to it. Without ground truth, "it returned data" says nothing about trust. Availability is reported but not used to compare providers, because every listed product is in stock.

**Fairness rules**

- Same model, prompt, machine and product list for every tool.
- Rotate which tool goes first in each path. You learn from the first tool, which makes the next one look easier.
- Write down the time of each run. Sites and APIs vary through the day.

## Workflow with Claude Code

Claude Code plays two separate roles: your assistant that builds the test harness, and the test subject that acts as the AI-builder user in path 3. Keep the roles apart, or you measure your own help instead of the product's docs.

- **Role 1, assistant.** Builds the repo, schema, runners and evaluation. You review every diff. It reads `CLAUDE.md` for context.
- **Role 2, test subject.** A fresh terminal `claude` session in an empty folder **outside the repo**, one per provider: `~/Projects/Personal/decodo-mcp-trials/decodo/`, `.../firecrawl/` and `.../zyte/`. Claude Code loads `CLAUDE.md` from parent folders, so a folder inside the repo would hand the agent the ground truth and the edge cases.
- **Isolate each role 2 session.** Each trial folder has `.claude/settings.json` with deny rules for `Bash`, `WebFetch`, `WebSearch` and every scraping MCP server except the provider under test, so the agent can reach the site only through that one MCP server. Check with `/permissions` and `/mcp` at the start of each session. Run the trials in the terminal, not the desktop app, because the desktop app adds browser and computer-use tools. Your global `~/.claude/CLAUDE.md` (git and reply-style rules only) still loads; name it in the report's method section.

**Repo layout**

```
decodo-dx-task/
  CLAUDE.md                 # context for role 1 only
  .env                      # API keys for every provider (gitignored)
  docs/spec.md              # copy of this plan
  src/schema.ts             # shared Zod product schema
  src/secrets.ts            # strips auth headers before anything is saved or logged
  src/groundtruth.ts        # builds groundtruth.json from the Store API
  src/runners/index.ts      # one interface: scrape(provider, urls) -> products, timings, cost, raw
  src/runners/decodo.ts
  src/runners/firecrawl.ts
  src/runners/zyte.ts
  src/run.ts                # CLI: npm run scrape -- <provider> [--target listing] [--limit N] [--dry-run]
  src/evaluate.ts           # validity, accuracy vs ground truth, latency, cost (API and MCP runs)
  app/                      # demo app: small server + one page, reuses src/runners
  data/groundtruth.json
  data/runs/<provider>-<path>-<timestamp>.json   # path = api or mcp
  logs/friction.md
  logs/workflow.md

~/Projects/Personal/decodo-mcp-trials/   # OUTSIDE the repo, no CLAUDE.md above it
  decodo/.claude/settings.json      # deny rules; the provider's MCP server is added here in step 9
  firecrawl/.claude/settings.json
  zyte/.claude/settings.json
```

**Path 3: MCP.** Add each tool's MCP server to Claude Code by following that tool's own docs, exactly as a new user would. The setup itself is data. For Decodo the hosted server takes a Bearer key; the Claude Code command will look roughly like this (check it against the docs on the day):

```
claude mcp add --transport http decodo https://mcp.decodo.com/mcp --header "Authorization: Bearer <API_KEY>"
```

Zyte's hosted server signs in with OAuth instead of a key: `claude mcp add --transport http zyte https://mcp.zyte.com/v1/mcp`, then `claude mcp login zyte`. Compare the two setup flows in the friction log.

Prompt, the same for all three tools:

> Using only the \<Provider\> MCP tools, extract the products shown on this category listing page: https://1dronas.lt/produkto-kategorija/orlaiviai/ Use only this page. Do not open other listing pages or any product pages. Save the result as products.json in this folder. Return a JSON array that matches \<the JSON Schema and field rules printed from the repo\>.

Record: tool calls made, errors, time, and whether the output passes the schema.

Save each session's final JSON in the repo as `data/runs/<provider>-mcp-<timestamp>.json`, so the evaluation scores MCP output against the same ground truth as the API runs. Score it with `npm run evaluate -- <file> --listing-page 1`.

## Evidence capture

Log each friction point the moment it happens. You cannot rebuild it accurately from memory at the end of the day.

**Friction log template** (one row per event; the first row is an example of the format, not a finding)

| Time | Tool | Path | Step | Expected | Actual | Severity | Evidence | Suggested fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 10:42 | Tool A | 2 | Auth | Example code runs with my key | 401 error, unclear message | Major | img/012.png | Example uses the same auth as the dashboard key |

**Severity scale**

- **Blocker:** you could not continue without a workaround.
- **Major:** it cost more than 5 minutes or gave a wrong result.
- **Minor:** annoying but recoverable.

**What else to save**

- A screen recording of each onboarding path. Its timestamps give you time to first success.
- Screenshots, named after their log row.
- Raw responses, one JSON file per run, named `<provider>-<path>-<timestamp>.json`, where path is `api` or `mcp`. Strip the Authorization header by name before saving: matching the key's value misses encoded forms such as Zyte's Basic auth.
- Claude Code transcripts for path 3.
- A workflow log: what you asked the AI, what it got wrong, and what you checked by hand. You need this for the live walkthrough.

## Deliverables and presentation

Two deliverables, both sent by the morning of December 4: a slide deck for management, quick to read and to present live or in a call, with no hard slide limit; and a PDF report with the full findings for developers. Write the report first, then cut the deck from it.

**Deck: Claude Slides. Present it directly or by screen share, and download it as PowerPoint or PDF for the email. About 10–12 slides, each readable at a glance. The core outline:**

1. Title and a one-line verdict.
2. Summary for decision makers: 3 findings, 3 recommendations.
3. Why these competitors: a positioning map of Decodo, Firecrawl and Zyte, placed from what you observed, not from marketing.
4. Setup and scorecard: the task, the paths, and easy to adopt / well documented / trustworthy per tool.
5. Onboarding: time to first success per path, per tool (a chart).
6. Where each product did well, where you got stuck, and expected vs actual.
7. Recommendations on impact × effort: quick wins plus one bold bet.
8. How you worked with AI, what you would do next, and whether you would want this work every day.

**Report: a PDF with the full findings, written in Claude Docs and exported.**

- Executive summary (the same content as slide 2).
- Method: sites, task, tools, paths, metrics, ground truth, fairness rules.
- Results per tool, with the metrics table.
- Friction log as product-team tickets: evidence, severity, suggested fix.
- Expected vs actual.
- Recommendations, each with its reasoning and evidence.
- Why Bright Data and Exa were left out.
- How you worked with AI, and next steps.
- Appendix: repo link and how to rerun the comparison.

**Rules**

- Each slide title states the finding, not the topic. Example of the form: "Tool A reached first data in 4 min, Tool B in 19 min", not "Onboarding".
- Every number on a slide points to its section in the report.
- Optional live demo after slide 5 (2–3 minutes): one live 5-product run per provider in the demo app, with the saved full runs as the fallback.

## How to stand out

Most candidates will scrape one page with both tools and list their impressions. You stand out by testing the path AI builders actually use, measuring trust against ground truth, and handing the product team work it can act on the next day.

1. **Test the way their real users work.** Go through an AI agent (path 3, MCP in Claude Code), not only curl. Count the agent's tool calls and errors until valid output. Few candidates will measure this, and it fits the role's focus on agent tooling.
2. **Measure accuracy on every product, not only success.** The Store API gives you ground truth for the whole sample.
3. **Justify the competitor set strategically:** a direct AI-native rival and an established extraction specialist, plus a documented reason for dropping Bright Data. Most candidates will pick a tool and give no reason.
4. **Write friction as ready-to-file tickets,** each with evidence, severity and a fix.
5. **Rank recommendations by impact × effort,** and include one innovation beyond matching competitors. The panel said Decodo wants to lead, not catch up.
6. **Speak to both audiences:** a 5-minute story for management and an appendix for developers.
7. **Make it reproducible.** One command reruns the comparison. Present it as the seed of an internal benchmark, which also shows the "help build features" duty.
8. **Be candid about Decodo.** Name its weaknesses with evidence, and credit what it does better. Flattery reads as weak judgment.
9. **Show your workflow honestly:** where AI saved time, where it was wrong, and what you checked by hand.
10. **Answer their "would you do this every day" question directly.** They called it the most important part.

**Do not overbuild.** The brief is 4–6 hours. A small set of scripts with a clear method beats a large framework.

**Innovation seeds.** Decide only after testing; the final recommendation must come from what you find.

- Detect structured sources (a Store API, JSON-LD, the sitemap) before scraping, and use them when they exist. Comes straight from 1dronas.lt.
- Schema in, typed JSON out on `/scrape`, if Decodo does not offer it.
- One-command agent setup that configures the MCP server and Agent Skills together.
- Agent-native sign-up: Bright Data's docs say an agent can create the account itself, without a sign-up form ([llms.txt](https://docs.brightdata.com/llms.txt)). Check what Decodo offers.
- Signed agent traffic (Web Bot Auth) as a trust feature.

## Steps and who does them

The work runs in 18 steps. "You" marks a manual step: either the step is the experience being measured, or it needs your judgment. "Claude Code" means the local agent does it and you review. "Claude (chat)" means it is built in the Claude chat from your notes and data. Keep the workflow log as you go; it is your evidence for step 18.

| # | Step | Who | Why |
| --- | --- | --- | --- |
| 1 | Sign up for Decodo, Firecrawl and Zyte with the recorder on, and log friction live | You | Sign-up is the onboarding you are testing, and credentials should not pass through an agent |
| 2 | Create API keys and put them in `.env` | You | Secrets stay with you |
| 3 | Scaffold the repo: schema, shared runner interface, ground-truth script, `CLAUDE.md` | Claude Code | Routine code; you review the diff |
| 4 | Build ground truth for all 69 Orlaiviai products from the Store API, then spot-check 5 in the browser | Claude Code, then you | The script is routine; the spot-check makes it trustworthy |
| 5 | Path 1: try the Decodo, Firecrawl and Zyte playgrounds | You | The UI experience is what you measure |
| 6 | Path 2: follow each quickstart and log doc friction while Claude Code writes the runner from the docs you point it to. Note how much code each provider needed | You + Claude Code | You judge the docs; the agent saves typing |
| 7 | Control run on books.toscrape.com (cut for time) | Claude Code | Proves the harness works |
| 8 | Full run on the 4 listing pages (69 products) per provider; save the raw responses | Claude Code | This data is the core evidence |
| 9 | Path 3: install each MCP server by following its own docs | You | The setup flow is the onboarding being measured |
| 10 | Path 3: run the extraction prompt in a fresh Claude Code session per provider, in its own folder outside the repo; record tool calls, errors and output | Claude Code (role 2); you observe | The agent is the test subject |
| 11 | Run the evaluation: validity, field accuracy, latency, cost | Claude Code | You sanity-check the numbers |
| 12 | Build the demo app on top of the runners (optional, only if time is left) | Claude Code; you review | Lets you show every provider live |
| 13 | Turn the friction log into tickets with severity and a suggested fix | Claude (chat) drafts; you decide | Severity is your judgment |
| 14 | Decide the recommendations: quick wins plus one bold bet | You; Claude challenges them | The panel will ask you to defend them |
| 15 | Write the report (Claude Docs, exported to PDF) | Claude (chat); you edit | Built from your data and notes |
| 16 | Build the slide deck (Claude Slides; PowerPoint or PDF) | Claude (chat); you edit | Cut from the report |
| 17 | Check both against the definition of done, then email them | You | Final responsibility is yours |
| 18 | Prepare the live walkthrough: workflow log, transcripts, a rehearsed demo | You | They asked to see how you work |

**Demo app (step 12)**

- A thin layer over the same runner code as the CLI, so the demo shows the real integrations.
- One page: a provider selector, "Show saved full run" (69 products, the default) and "Run live" (5 products), a results table with each field marked green or red against ground truth, and a summary row with valid %, accuracy %, median latency and credits used.
- API keys stay on the server; the browser never sees them.
- Live mode is a bonus. If a call is slow or fails during the interview, switch to the saved run, and say that a slow or failed call is itself a finding.
- It shows API results only (path 2). Show path 3 from the Claude Code transcripts or the recording.
- Build it after the full runs. The data is the deliverable; the app presents it.

## Open decisions

All decisions are made. The plan is ready to carry out.

- [x] Competitors: Firecrawl and Zyte. Bright Data dropped (payment method required at sign-up); Exa dropped for time.
- [x] Depth: all three providers on all three paths. Listing pages only; availability not compared, because all 69 products are in stock.
- [x] Sites: 1dronas.lt, plus books.toscrape.com as control (cut for time).
- [x] Paths: dashboard, docs + SDK, MCP in Claude Code. The agent-from-docs test moves to "What I'd do next".
- [x] Deliverables: a slide deck for management (no hard limit; present live; download as PowerPoint or PDF) and a full PDF report for developers.
- [x] Deadline: the morning of December 4.
- [x] Live slot: 15–20 minutes.
- [x] 1dronas.lt category: Orlaiviai (aircraft), 69 products.

Only email the TA partner a question if you are blocked. The brief already answers most questions, and asking about something it covers reads as not having read it.
