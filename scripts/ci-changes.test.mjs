// scripts/ci-changes.sh and the job conditions in .github/workflows/ci.yml: each scenario commits synthetic files to a
// throwaway git repository, runs the real script against it, and feeds its outputs to the `if:` expressions copied
// verbatim from ci.yml. A guard also keeps every script used on the auth-e2e path out of the skip list.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("./ci-changes.sh", import.meta.url));
const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const repo = mkdtempSync(join(tmpdir(), "ci-changes-test-"));
afterAll(() => rmSync(repo, { recursive: true, force: true }));

const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
git("init", "-q", "-b", "main");
git("config", "user.email", "ci@example.invalid");
git("config", "user.name", "ci-test");
git("commit", "-q", "--allow-empty", "-m", "base");
const base = git("rev-parse", "HEAD");

let n = 0;
// A branch from the base with the given files changed; returns the script's outputs for that diff.
const changes = (files) => {
  git("checkout", "-q", "-b", `case-${++n}`, base);
  for (const f of files) {
    mkdirSync(dirname(join(repo, f)), { recursive: true });
    writeFileSync(join(repo, f), `change ${n}\n`);
  }
  git("add", "-A");
  git("commit", "-q", "-m", `case ${n}`);
  return outputs(execFileSync(script, [base], { cwd: repo, encoding: "utf8" }));
};
const outputs = (text) => Object.fromEntries(text.trim().split("\n").map((l) => l.split("=")));

// Evaluates a job's `if:` from ci.yml with the given event and `changes` outputs (string comparisons only).
const workflow = readFileSync(join(repoRoot, ".github/workflows/ci.yml"), "utf8");
const condition = (job) => {
  const m = workflow.match(new RegExp(`\\n  ${job}:\\n[\\s\\S]*?\\n    if: (?:>-\\n((?:      .*\\n)+)|(.*)\\n)`));
  if (!m) throw new Error(`no if: for job ${job}`);
  return (m[1] ?? m[2]).replace(/\s+/g, " ").trim();
};
const runs = (job, event, out) => {
  const js = condition(job)
    .replace(/needs\.changes\.outputs\.(\w+)/g, (_, k) => JSON.stringify(out[k] ?? ""))
    .replace(/github\.event_name/g, JSON.stringify(event))
    .replace(/'([^']*)'/g, (_, s) => JSON.stringify(s))
    .replace(/==/g, "===")
    .replace(/!===/g, "!==");
  expect(js).toMatch(/^[\s"\w\-()|&!=]+$/);
  return new Function(`return (${js});`)();
};
const jobs = (event, out) => ({
  app: runs("app", event, out),
  "compose-smoke": runs("compose", event, out),
});

describe("pull_request scenarios", () => {
  it.each([
    ["1 documentation", ["docs/specs/x.md", "README.md", "AGENTS.md"], { app: false, "compose-smoke": false }],
    ["graphic assets", ["public/brand/logo.svg", "public/img/hero.png"], { app: true, "compose-smoke": true }],
    ["n8n workflow sources and their tests", ["integrations/n8n/workflows/crm-signup.json", "integrations/n8n/src/comun/campos.js", "test/n8n-harness.ts", "src/integrations/commerce-n8n.int.test.ts", "scripts/n8n-build.mjs"], { app: true, "compose-smoke": true }],
    ["operational scripts", ["scripts/backup.sh", "scripts/http-check.sh", "scripts/seed-demo.mjs", ".gitignore"], { app: true, "compose-smoke": true }],
    // Option approved on 2026-11-11: authenticated E2E remains available locally but is no longer a GitHub Actions job.
    ["2 visual only (approved: runs)", ["src/app/globals.css", "src/components/ui/button.tsx"], { app: true, "compose-smoke": true }],
    ["3 dashboard (approved: runs)", ["src/app/app/page.tsx", "src/crm/dashboard.ts"], { app: true, "compose-smoke": true }],
    ["4 signup / login", ["src/app/login/page.tsx", "src/app/signup/page.tsx", "src/auth/actions.ts"], { app: true, "compose-smoke": true }],
    ["4b password recovery", ["src/app/forgot-password/page.tsx", "src/app/set-password/page.tsx", "src/app/auth/confirm/page.tsx"], { app: true, "compose-smoke": true }],
    ["5 middleware / authorization", ["src/proxy.ts", "src/auth/guards.ts", "src/app/app/admin/usuarios/actions.ts"], { app: true, "compose-smoke": true }],
    ["6 migrations / grants / RLS", ["drizzle/0007_x.sql", "docker/db/app-grants.sql", "supabase/local-app-role.sql", "supabase/config.toml"], { app: true, "compose-smoke": true }],
    ["6b versioned SQL under docs", ["docs/sql/policy.sql"], { app: true, "compose-smoke": true }],
    ["7 CI workflows and the filter itself", [".github/workflows/ci.yml", "scripts/ci-changes.sh"], { app: true, "compose-smoke": true }],
    ["infrastructure and dependencies", ["Dockerfile", "compose.yaml", "package-lock.json", ".nvmrc", "tsconfig.json", "next.config.ts"], { app: true, "compose-smoke": true }],
    ["E2E specs and Playwright config", ["e2e/dashboard.spec.ts", "playwright.config.ts", "scripts/auth-e2e.sh"], { app: true, "compose-smoke": true }],
    ["unknown new path", ["tools/new-thing.js"], { app: true, "compose-smoke": true }],
    ["one auth file among skippable ones", ["docs/a.md", "public/brand/logo.svg", "src/auth/rules.ts"], { app: true, "compose-smoke": true }],
    ["non-image file under public", ["public/robots.txt"], { app: true, "compose-smoke": true }],
  ])("%s", (_, files, expected) => {
    expect(jobs("pull_request", changes(files))).toEqual(expected);
  });


});

describe("full battery outside pull requests", () => {
  const all = { app: true, "compose-smoke": true };
  // workflow_dispatch has no github.event.before, so the workflow passes an empty base. schedule goes through
  // scripts/ci-nightly-gate.sh (its own test); when the gate asks for a full run, the same outputs run everything.
  it.each(["workflow_dispatch", "schedule"])("%s: code=true runs app and Compose checks", (event) => {
    const out = outputs(execFileSync(script, [""], { cwd: repo, encoding: "utf8" }));
    expect(out).toEqual({ code: "true" });
    expect(jobs(event, out)).toEqual(all);
  });
  it("runs on pull requests to main, not on push: the main ruleset makes the tested tree the merged one", () => {
    const on = workflow.match(/\non:\n([\s\S]*?)\npermissions:/)[1];
    expect(on).toMatch(/\n  pull_request:\n    branches: \[main\]\n/);
    expect(on).not.toMatch(/\n  push:/);
  });
  it("workflow keeps both full-run triggers and the changes output", () => {
    expect(workflow).toMatch(/\n  workflow_dispatch:\n/);
    expect(workflow).toMatch(/\n  schedule:\n    - cron: "[^"]+"\n/);
    expect(workflow).not.toMatch(/auth-e2e:/);
    expect(workflow).not.toMatch(/continue-on-error/);
  });
  it("auth-e2e is not a GitHub Actions job and check names stay stable", () => {
    const names = [...workflow.matchAll(/\n    name: (.+)\n/g)].map((m) => m[1]);
    expect(names).toEqual(["changes", "app", "compose-smoke"]);
  });
});
