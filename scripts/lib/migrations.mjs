// Locates the versioned migrations relative to this file, so the runner behaves the same from any working directory (F-03).
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const defaultMigrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));

// The journal is always versioned; its absence means a broken checkout or image, never "nothing to apply".
export function resolveMigrationsFolder(folder = defaultMigrationsFolder) {
  if (!existsSync(join(folder, "meta", "_journal.json"))) {
    throw new Error("migrations journal not found (drizzle/meta/_journal.json)");
  }
  return folder;
}
