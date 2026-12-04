# decodo-dx-task

Compares the Decodo Web Data API, Firecrawl and Zyte API on product data extraction
(title, price, currency, availability, URL) from one shop category: 1dronas.lt, Orlaiviai, 69 products.
The plan is in [docs/spec.md](docs/spec.md).

## Requirements

- **Node.js 24 or later.** The scripts run the `.ts` files directly with Node's built-in
  type stripping, so there is no build step. Older Node versions do not work.
- API keys for the providers you run, in `.env`.

## Setup

```bash
npm install
cp .env.example .env   # then add your keys
```

## Commands

```bash
npm run groundtruth                                   # data/groundtruth.json from the Store API and listing pages
npm run scrape -- <decodo|firecrawl|zyte> --dry-run   # list the URLs, no provider call
npm run scrape -- <provider> [--target listing|products] [--limit N]   # default: the 4 listing pages
npm run evaluate -- data/runs/<provider>-<path>-<timestamp>.json [--listing-page N]
npm run compare                                       # logs/results.md from data/evals/
npm test
npm run typecheck
```
