import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { defaultMigrationsFolder, resolveMigrationsFolder } from "./migrations.mjs";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));
const tempDirs = [];
const tempDir = () => {
  const dir = mkdtempSync(join(tmpdir(), "crm-migrations-"));
  tempDirs.push(dir);
  return dir;
};

describe("resolveMigrationsFolder (F-03)", () => {
  afterEach(() => tempDirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

  it("points at the repository drizzle folder regardless of the working directory", () => {
    expect(defaultMigrationsFolder).toBe(join(repoRoot, "drizzle"));
    expect(resolveMigrationsFolder()).toBe(defaultMigrationsFolder);
  });

  it("accepts a folder with a journal", () => {
    const dir = tempDir();
    mkdirSync(join(dir, "meta"));
    writeFileSync(join(dir, "meta", "_journal.json"), '{"version":"7","dialect":"postgresql","entries":[]}');
    expect(resolveMigrationsFolder(dir)).toBe(dir);
  });

  it("throws when the journal is missing instead of reporting success", () => {
    expect(() => resolveMigrationsFolder(tempDir())).toThrow(/journal not found/);
  });

  it("migrate.mjs run from another directory finds the journal and never reports 'none generated'", () => {
    // Unreachable database: the runner must get past the journal check and fail on the connection, not exit 0.
    const res = spawnSync(process.execPath, [join(repoRoot, "scripts", "migrate.mjs")], {
      cwd: tempDir(),
      env: { PATH: process.env.PATH, DATABASE_URL: "postgres://user:pass@127.0.0.1:1/db?connect_timeout=2" },
      encoding: "utf8",
      timeout: 15_000,
    });
    expect(res.status).not.toBe(0);
    expect(res.stdout + res.stderr).not.toMatch(/none generated|journal not found|up to date/);
  });
});
