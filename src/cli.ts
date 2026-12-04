import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { safeError } from "./secrets.ts";

/** True when the module is the script Node was started with (works on every Node 24 release). */
function isMain(moduleUrl: string): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(moduleUrl));
  } catch {
    return false;
  }
}

/** Runs main() only when the module is started as a script. Errors are logged without secrets. */
export function runMain(moduleUrl: string, main: () => Promise<void>): void {
  if (!isMain(moduleUrl)) return;
  main().catch((err: unknown) => {
    safeError(err);
    process.exitCode = 1;
  });
}
