import type { ProviderRunner } from "./types.ts";

/**
 * Decodo Web Data API.
 * TODO: implement from the Decodo docs. Read the key with requireKey("DECODO_API_KEY") from ../env.ts.
 * Map the response to Product (../schema.ts) and report usage per call.
 */
export const decodo: ProviderRunner = {
  name: "decodo",
  async scrapeUrl(_url) {
    throw new Error("decodo runner is not implemented yet");
  },
};
