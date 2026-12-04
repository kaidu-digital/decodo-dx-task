import type { ProviderRunner } from "./types.ts";

/**
 * Zyte API.
 * TODO: implement from the Zyte API docs. Read the key with requireKey("ZYTE_API_KEY") from ../env.ts.
 * Map the response to Product (../schema.ts) and report usage per call.
 */
export const zyte: ProviderRunner = {
  name: "zyte",
  async scrapeUrl(_url) {
    throw new Error("zyte runner is not implemented yet");
  },
};
