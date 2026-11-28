// Guard the domain against deployment-provider SDK dependencies.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
const SRC = join(process.cwd(), "src");
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}
describe("dependency boundaries", () => {
  it("no Cloudflare Workers SDK dependencies in application source", () => {
    const offenders = files(SRC)
      .filter((f) => /@opennextjs\/cloudflare|cloudflare:|@cloudflare\/|@\/infra\/cloudflare/.test(readFileSync(f, "utf8")))
      .map((f) => relative(process.cwd(), f));
    expect(offenders).toEqual([]);
  });
  it("auth rules stay pure and have no imports", () => {
    expect(readFileSync(join(SRC, "auth", "rules.ts"), "utf8")).not.toMatch(/^import /m);
  });
});
