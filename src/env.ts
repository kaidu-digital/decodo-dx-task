/**
 * API keys come from .env (git-ignored). Never log, print or write a key value.
 * Read a key with requireKey(). Pass provider data through sanitize() or safeLog()
 * from ./secrets.ts before it is saved or logged.
 */
import { existsSync } from "node:fs";

const ENV_FILE = new URL("../.env", import.meta.url);
let loaded = false;

/** Loads .env once, on first use. */
function loadEnv(): void {
  if (loaded) return;
  loaded = true;
  if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);
}

export const KEY_ENV_VARS = ["DECODO_API_KEY", "FIRECRAWL_API_KEY", "ZYTE_API_KEY"] as const;
export type KeyEnvVar = (typeof KEY_ENV_VARS)[number];

/** Returns the key value. The error message names the variable, never the value. */
export function requireKey(name: KeyEnvVar): string {
  loadEnv();
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not set. Add it to .env (see .env.example).`);
  return value;
}

/** All key values that are set, for redaction only. Never log the result. */
export function keyValues(): string[] {
  loadEnv();
  return KEY_ENV_VARS.map((name) => process.env[name]?.trim() ?? "").filter((v) => v.length >= 8);
}
