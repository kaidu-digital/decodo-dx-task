import type { ProviderRunner } from "./types.ts";

/**
 * Firecrawl.
 * TODO: implement from the Firecrawl docs. Read the key with requireKey("FIRECRAWL_API_KEY") from ../env.ts.
 * Map the response to Product (../schema.ts) and report usage per call.
 */
export const firecrawl: ProviderRunner = {
  name: "firecrawl",
  async scrapeUrl(_url) {
    throw new Error("firecrawl runner is not implemented yet");
  },
};
