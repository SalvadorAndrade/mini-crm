// scripts/ci-nightly-gate.sh without network: a fake gh on PATH answers the runs query from a synthetic run history,
// applying the same event/branch/status filters as the GitHub API, so "the previous night failed" comes from the
// filter and not from a canned answer. The output then goes through the app/Compose `if:` expressions of ci.yml.
// Synthetic commits (aaa…, bbb…) are not in any clone, so ci-changes.sh answers code=true for them; the
// documentation-aware cases use a throwaway git repository with real commits instead.
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("./ci-nightly-gate.sh", import.meta.url));
const workflow = readFileSync(fileURLToPath(new URL("../.github/workflows/ci.yml", import.meta.url)), "utf8");
const root = mkdtempSync(join(tmpdir(), "ci-nightly-gate-test-"));
const bin = join(root, "bin");
const runsFile = join(root, "runs.json");
const log = join(root, "gh.log");
afterAll(() => rmSync(root, { recursive: true, force: true }));

mkdirSync(bin);
// Fake gh: `gh api <path?query> --jq …`. FAKE_GH_FAIL=1 simulates an API/auth error; runs are newest first.
writeFileSync(
  join(bin, "gh"),
  `#!/usr/bin/env node
const fs = require("node:fs");
fs.appendFileSync(process.env.GH_LOG, process.argv.slice(2).join(" ") + "\\n");
if (process.env.FAKE_GH_FAIL === "1") { console.error("HTTP 403"); process.exit(1); }
const q = new URL("https://x/" + process.argv[3]).searchParams;
const runs = JSON.parse(fs.readFileSync(process.env.FAKE_RUNS, "utf8")).filter((r) =>
  (!q.get("event") || r.event === q.get("event")) && (!q.get("branch") || r.branch === q.get("branch")) &&
  (!q.get("status") || r.conclusion === q.get("status")));
console.log(runs[0]?.head_sha ?? "");
`,
);
chmodSync(join(bin, "gh"), 0o755);

const A = "a".repeat(40);
const B = "b".repeat(40);
const C = "c".repeat(40);
const run = (event, head_sha, conclusion, branch = "main") => ({ event, head_sha, conclusion, branch });

const gate = (sha, runs, env = {}, cwd = undefined) => {
  writeFileSync(runsFile, JSON.stringify(runs));
  writeFileSync(log, "");
  const r = spawnSync(script, [sha], {
    cwd,
    encoding: "utf8",
    env: { PATH: `${bin}:${process.env.PATH}`, GH_REPO: "owner/repo", GH_LOG: log, FAKE_RUNS: runsFile, ...env },
  });
  expect(r.status).toBe(0);
  return Object.fromEntries(r.stdout.trim().split("\n").map((l) => l.split("=")));
};

// The same evaluation as scripts/ci-changes.test.mjs, for a schedule event.
const condition = (job) => {
  const m = workflow.match(new RegExp(`\\n  ${job}:\\n[\\s\\S]*?\\n    if: (?:>-\\n((?:      .*\\n)+)|(.*)\\n)`));
  return (m[1] ?? m[2]).replace(/\s+/g, " ").trim();
};
const nightly = (out) =>
  Object.fromEntries(
    ["app", "compose"].map((job) => {
      const js = condition(job)
        .replace(/needs\.changes\.outputs\.(\w+)/g, (_, k) => JSON.stringify(out[k]))
        .replace(/github\.event_name/g, '"schedule"')
        .replace(/'([^']*)'/g, (_, s) => JSON.stringify(s))
        .replace(/==/g, "===");
      return [job, new Function(`return (${js});`)()];
    }),
  );
const FULL = { app: true, compose: true };
const NONE = { app: false, compose: false };

describe("nightly gate", () => {
  it("change: main moved since the last successful night → full battery", () => {
    const out = gate(B, [run("schedule", A, "success")]);
    expect(out).toEqual({ code: "true" });
    expect(nightly(out)).toEqual(FULL);
  });

  it("no change: main is the commit of the last successful night → nothing beyond changes starts", () => {
    const out = gate(A, [run("schedule", A, "success")]);
    expect(out).toEqual({ code: "false" });
    expect(nightly(out)).toEqual(NONE);
  });

  it("previous night failed on the same commit → retried in full", () => {
    expect(gate(B, [run("schedule", B, "failure"), run("schedule", A, "success")])).toEqual({ code: "true" });
  });

  it("previous night was cancelled on the same commit → retried in full", () => {
    expect(gate(B, [run("schedule", B, "cancelled"), run("schedule", A, "success")])).toEqual({ code: "true" });
  });

  it("after the retry succeeds, the next night with no change skips", () => {
    expect(gate(B, [run("schedule", B, "success"), run("schedule", B, "failure"), run("schedule", A, "success")])).toEqual({
      code: "false",
    });
  });

  it("only nightly runs on main count: a green push or PR run of the same commit does not skip the night", () => {
    expect(gate(C, [run("push", C, "success"), run("pull_request", C, "success", "feature"), run("schedule", A, "success")])).toEqual({
      code: "true",
    });
  });

  it("no successful nightly run on record → full battery", () => {
    expect(gate(A, [])).toEqual({ code: "true" });
    expect(gate(A, [run("schedule", A, "failure")])).toEqual({ code: "true" });
  });

  it("API error (token, permissions, rate limit) → full battery", () => {
    expect(gate(A, [run("schedule", A, "success")], { FAKE_GH_FAIL: "1" })).toEqual({ code: "true" });
  });

  it("gh missing from PATH → full battery", () => {
    const empty = join(root, "empty");
    mkdirSync(empty, { recursive: true });
    const r = spawnSync("/bin/bash", [script, A], { encoding: "utf8", env: { PATH: empty, GH_REPO: "owner/repo" } });
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe("code=true");
  });

  it("unexpected answer or missing current commit → full battery", () => {
    expect(gate(A, [run("schedule", "not-a-sha", "success")])).toEqual({ code: "true" });
    expect(gate("", [run("schedule", A, "success")])).toEqual({ code: "true" });
  });

  it("queries successful scheduled runs of ci.yml on main, newest first", () => {
    gate(A, [run("schedule", A, "success")]);
    expect(readFileSync(log, "utf8")).toContain(
      "api repos/owner/repo/actions/workflows/ci.yml/runs?event=schedule&branch=main&status=success&per_page=1",
    );
  });
});

describe("documentation-aware nightly gate", () => {
  const repo = join(root, "repo");
  mkdirSync(repo);
  const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
  git("init", "-q", "-b", "main");
  git("config", "user.email", "ci@example.invalid");
  git("config", "user.name", "ci-test");
  // Each commit on main changes the given files; returns its sha.
  const commit = (...files) => {
    for (const f of files) {
      mkdirSync(join(repo, f, ".."), { recursive: true });
      writeFileSync(join(repo, f), `${f} ${Math.random()}\n`);
    }
    git("add", "-A");
    git("commit", "-q", "--allow-empty", "-m", files.join(" ") || "empty");
    return git("rev-parse", "HEAD");
  };
  const tested = commit("src/app.ts");
  const docs1 = commit("docs/notes.md");
  const docs2 = commit("README.md", "docs/specs/x.md");
  const code = commit("src/app.ts");
  const sql = commit("docs/integrations/schema.sql");
  const nightGate = (sha, last = tested) => gate(sha, [run("schedule", last, "success")], {}, repo);

  it("only documentation changed since the last successful night → skip", () => {
    expect(nightGate(docs1)).toEqual({ code: "false" });
    expect(nightGate(docs2)).toEqual({ code: "false" });
    expect(nightly(nightGate(docs2))).toEqual(NONE);
  });

  it("code anywhere in the range since the last successful night → full battery", () => {
    expect(nightGate(code)).toEqual({ code: "true" });
    expect(nightly(nightGate(code))).toEqual(FULL);
  });

  it("versioned SQL under docs/ counts as code → full battery", () => {
    expect(nightGate(sql, code)).toEqual({ code: "true" });
  });

  it("a skipped documentation night becomes the reference: later documentation still skips, later code still runs", () => {
    expect(nightGate(docs2, docs1)).toEqual({ code: "false" });
    expect(nightGate(code, docs2)).toEqual({ code: "true" });
  });

  it("last tested commit missing from the clone → full battery", () => {
    expect(nightGate(docs1, "d".repeat(40))).toEqual({ code: "true" });
  });

  it("works from any working directory inside the clone (ci-changes.sh is resolved next to the gate)", () => {
    mkdirSync(join(repo, "docs"), { recursive: true });
    expect(gate(docs1, [run("schedule", tested, "success")], {}, join(repo, "docs"))).toEqual({ code: "false" });
  });
});

describe("workflow wiring", () => {
  it("schedule goes through the gate; other events keep the path filter", () => {
    expect(workflow).toMatch(/if \[\[ "\$EVENT" == schedule \]\]; then\n\s+\.\/scripts\/ci-nightly-gate\.sh "\$GITHUB_SHA"/);
    expect(workflow).toMatch(/else\n\s+\.\/scripts\/ci-changes\.sh "\$BASE"/);
  });
  it("changes can read Actions runs and nightly runs queue instead of cancelling each other", () => {
    expect(workflow).toMatch(/permissions:\n\s+contents: read\n\s+actions: read\n/);
    expect(workflow).toContain("cancel-in-progress: ${{ github.event_name != 'schedule' }}");
  });
});
