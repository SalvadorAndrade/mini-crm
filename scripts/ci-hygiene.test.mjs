// Repository hygiene checks of the `changes` job in .github/workflows/ci.yml (formerly the repository-guardrails
// workflow): the step scripts are taken verbatim from ci.yml and run with bash against a throwaway git repository, so
// whitespace errors, conflict markers and missing governance files must fail exactly as they would in CI.
import { spawnSync, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const workflow = readFileSync(join(repoRoot, ".github/workflows/ci.yml"), "utf8");
const root = mkdtempSync(join(tmpdir(), "ci-hygiene-test-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

// The `run: |` block of a named step, dedented.
const stepScript = (name) => {
  const m = workflow.match(new RegExp(`\\n      - name: ${name}\\n(?:        (?!run:).*\\n)*        run: \\|\\n((?:          .*\\n|\\n)+)`));
  if (!m) throw new Error(`no run block for step ${name}`);
  return m[1].replace(/^ {10}/gm, "");
};
const whitespace = stepScript("Check whitespace and conflict markers");
const governance = stepScript("Verify project governance files");
const GOVERNANCE = ["CLAUDE.md", "docs/planning/sprint-000-supervised-delivery.md", "docs/architecture/adr-001-deployment-portability.md"];

let n = 0;
// A repository with the governance files committed as its base; `files` are then committed on top of it.
const repoWith = (files, { omit = [], baseFiles = {} } = {}) => {
  const repo = join(root, `case-${++n}`);
  mkdirSync(repo);
  const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
  const write = (f, text) => {
    mkdirSync(dirname(join(repo, f)), { recursive: true });
    writeFileSync(join(repo, f), text);
  };
  git("init", "-q", "-b", "main");
  git("config", "user.email", "ci@example.invalid");
  git("config", "user.name", "ci-test");
  for (const f of GOVERNANCE.filter((g) => !omit.includes(g))) write(f, "governance\n");
  write("README.md", "base\n");
  for (const [f, text] of Object.entries(baseFiles)) write(f, text);
  git("add", "-A");
  git("commit", "-q", "-m", "base");
  const base = git("rev-parse", "HEAD");
  for (const [f, text] of Object.entries(files)) write(f, text);
  git("add", "-A");
  git("commit", "-q", "--allow-empty", "-m", "change");
  return { repo, base };
};
const bash = (script, repo, env = {}) =>
  spawnSync("bash", ["-e", "-c", script], { cwd: repo, encoding: "utf8", env: { PATH: process.env.PATH, ...env } });

describe("whitespace and conflict markers", () => {
  it("a clean change passes", () => {
    const { repo, base } = repoWith({ "src/a.ts": "export const a = 1;\n" });
    expect(bash(whitespace, repo, { BASE: base }).status).toBe(0);
  });

  it("trailing whitespace introduced by the change fails", () => {
    const { repo, base } = repoWith({ "src/a.ts": "export const a = 1;   \n" });
    const r = bash(whitespace, repo, { BASE: base });
    expect(r.status).not.toBe(0);
    expect(r.stdout + r.stderr).toContain("trailing whitespace");
  });

  it.each(["<<<<<<< HEAD", "=======", ">>>>>>> main"])("a conflict marker (%s) fails", (marker) => {
    const { repo, base } = repoWith({ "src/a.ts": `export const a = 1;\n${marker}\n` });
    const r = bash(whitespace, repo, { BASE: base });
    expect(r.status).not.toBe(0);
  });

  it("a pre-existing marker-like line in a lockfile is ignored by the tree scan", () => {
    const { repo, base } = repoWith({ "src/a.ts": "ok\n" }, { baseFiles: { "deps.lock": "=======\n" } });
    expect(bash(whitespace, repo, { BASE: base }).status).toBe(0);
  });

  it("a conflict marker introduced by the change fails even in a lockfile (git diff --check)", () => {
    const { repo, base } = repoWith({ "deps.lock": "=======\n" });
    expect(bash(whitespace, repo, { BASE: base }).status).not.toBe(0);
  });

  it.each([["empty", ""], ["all zeros", "0".repeat(40)], ["unknown", "f".repeat(40)]])(
    "an %s base (schedule, manual run, new branch) checks the last commit",
    (_, BASE) => {
      const { repo } = repoWith({ "src/a.ts": "bad \n" });
      expect(bash(whitespace, repo, { BASE }).status).not.toBe(0);
      const clean = repoWith({ "src/a.ts": "ok\n" });
      expect(bash(whitespace, clean.repo, { BASE }).status).toBe(0);
    },
  );
});

describe("governance files", () => {
  it("present and non-empty → passes", () => {
    expect(bash(governance, repoWith({}).repo).status).toBe(0);
  });

  it.each(GOVERNANCE)("missing %s → fails", (f) => {
    expect(bash(governance, repoWith({}, { omit: [f] }).repo).status).not.toBe(0);
  });

  it.each(GOVERNANCE)("empty %s → fails", (f) => {
    expect(bash(governance, repoWith({ [f]: "" }).repo).status).not.toBe(0);
  });
});

describe("workflow wiring", () => {
  const changesJob = workflow.match(/\n  changes:\n([\s\S]*?)\n  app:\n/)[1];

  it("hygiene runs inside changes, before the path filter, so a failure fails the required changes check", () => {
    const order = ["Check whitespace and conflict markers", "Verify project governance files", "id: filter"].map((s) =>
      changesJob.indexOf(s),
    );
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("hygiene diffs against the PR base or the previous main commit, with full history", () => {
    expect(changesJob).toContain("fetch-depth: 0");
    expect(changesJob).toContain("BASE: ${{ github.event.pull_request.base.sha || github.event.before }}");
  });

  it("the separate repository-guardrails workflow is gone, and no workflow-level path filter can leave checks pending", () => {
    expect(existsSync(join(repoRoot, ".github/workflows/repository-guardrails.yml"))).toBe(false);
    expect(workflow).not.toMatch(/^\s+paths(-ignore)?:/m);
  });
});
