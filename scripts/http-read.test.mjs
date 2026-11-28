// scripts/http-read.sh argument validation, without network: a fake curl on PATH records each invocation, so an
// invalid argument must exit 2 before curl is ever started. Synthetic key only.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("./http-read.sh", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "http-read-test-"));
const bin = join(root, "bin");
const home = join(root, "home");
const log = join(root, "curl.log");
const SYNTHETIC_KEY = "synthetic-n8n-key-0000";

mkdirSync(bin);
mkdirSync(home);
// Fake curl: logs argv (one per line) and the header read from fd 3, never touches the network.
writeFileSync(
  join(bin, "curl"),
  `#!/bin/sh\nfor a in "$@"; do printf 'arg:%s\\n' "$a"; done >>"$CURL_LOG"\n` +
    `if [ -r /dev/fd/3 ]; then printf 'fd3:%s\\n' "$(cat /dev/fd/3)" >>"$CURL_LOG"; fi\nexit 0\n`,
);
chmodSync(join(bin, "curl"), 0o755);

afterAll(() => rmSync(root, { recursive: true, force: true }));
beforeEach(() => rmSync(log, { force: true }));

const run = (...args) => {
  const r = spawnSync("bash", [script, ...args], {
    encoding: "utf8",
    env: { PATH: `${bin}:/usr/bin:/bin`, HOME: home, CURL_LOG: log },
  });
  return { status: r.status, stderr: r.stderr, curl: existsSync(log) ? readFileSync(log, "utf8") : null };
};

const writeKey = (mode) => {
  const dir = join(home, ".config", "mini-crm");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "n8n-api-key"), `${SYNTHETIC_KEY}\n`);
  chmodSync(join(dir, "n8n-api-key"), mode);
};

describe("rejects without starting curl (exit 2)", () => {
  const cases = {
    "path traversal": ["https://n8n.example.test/api/v1/../rest/workflows"],
    "encoded-looking traversal kept literal": ["https://n8n.example.test/api/v1/a/..%2f"],
    "double slash": ["https://n8n.example.test//api/v1/workflows"],
    "userinfo (@)": ["https://user@n8n.example.test/api/v1/workflows"],
    "embedded url in query": ["https://crm.example.test/login?next=https://example.com"],
    fragment: ["https://api.crisp.chat/v1/website#x"],
    "glob characters": ["https://api.crisp.chat/v1/{a,b}"],
    "host not allowed": ["https://example.com/"],
    "look-alike host": ["https://n8n.example.test.evil.test/api/v1/"],
    "plain http to external host": ["http://api.crisp.chat/v1/website"],
    "non-default port on external host": ["https://api.crisp.chat:8443/v1/website"],
    "other scheme": ["file:///etc/passwd"],
    "POST via -X": ["-X", "POST", "https://api.crisp.chat/v1/website"],
    "PUT via --request": ["--request", "PUT", "https://api.crisp.chat/v1/website"],
    "body via --data": ["--data", "@.env", "https://n8n.example.test/api/v1/workflows"],
    "upload via -T": ["-T", ".env", "https://n8n.example.test/api/v1/workflows"],
    "header injection": ["-H", "X-Test: 1", "https://api.crisp.chat/v1/website"],
    "unsupported auth": ["--auth", "crisp", "https://api.crisp.chat/v1/website"],
    "n8n key to another host": ["--auth", "n8n", "https://api.crisp.chat/v1/website"],
    "n8n key outside /api/v1": ["--auth", "n8n", "https://n8n.example.test/rest/workflows"],
    "output outside temp area": ["--out", "/tmp/x.json", "https://crm.example.test/api/health"],
    "output traversal": ["--out", "${TMPDIR:-/tmp}/mini-crm/../x", "https://crm.example.test/api/health"],
    "no url": [],
    "two urls": ["https://api.crisp.chat/v1/a", "https://api.crisp.chat/v1/b"],
  };
  for (const [name, args] of Object.entries(cases)) {
    it(name, () => {
      const r = run(...args);
      expect(r.status).toBe(2);
      expect(r.curl).toBeNull();
    });
  }

  it("n8n key file missing or not mode 600", () => {
    rmSync(join(home, ".config"), { recursive: true, force: true });
    expect(run("--auth", "n8n", "https://n8n.example.test/api/v1/workflows")).toMatchObject({ status: 2, curl: null });
    writeKey(0o644);
    const r = run("--auth", "n8n", "https://n8n.example.test/api/v1/workflows");
    expect(r).toMatchObject({ status: 2, curl: null });
    expect(r.stderr).not.toContain(SYNTHETIC_KEY);
  });
});

describe("valid requests reach curl as a single read-only call", () => {
  const args = (curl) => curl.split("\n").filter((l) => l.startsWith("arg:")).map((l) => l.slice(4));
  const assertReadOnly = (a) => {
    for (const flag of ["--data", "-d", "--data-binary", "--form", "-F", "--upload-file", "-T", "--location", "-L"]) {
      expect(a).not.toContain(flag);
    }
    expect(a).toEqual(expect.arrayContaining(["-q", "--globoff", "--max-redirs", "0"]));
  };

  it("GET by default, https only", () => {
    const r = run("https://crm.example.test/api/health");
    expect(r.status).toBe(0);
    const a = args(r.curl);
    assertReadOnly(a);
    expect(a.join(" ")).toContain("--proto =https --max-redirs 0 --request GET");
    expect(a.at(-1)).toBe("https://crm.example.test/api/health");
  });

  it("HEAD with --head and a query string", () => {
    const r = run("--head", "https://api.crisp.chat/v1/website/x/conversations/1?filter_not_resolved=1");
    expect(r.status).toBe(0);
    const a = args(r.curl);
    assertReadOnly(a);
    expect(a).toContain("--head");
    expect(a).not.toContain("--request");
  });

  it("localhost may use http", () => {
    expect(run("http://localhost:3000/api/health").status).toBe(0);
  });

  it("n8n key goes as a header through fd 3, never on argv", () => {
    writeKey(0o600);
    const r = run("--auth", "n8n", "https://n8n.example.test/api/v1/workflows/abc");
    expect(r.status).toBe(0);
    expect(args(r.curl).join("\n")).not.toContain(SYNTHETIC_KEY);
    expect(args(r.curl)).toContain("@/dev/fd/3");
    expect(r.curl).toContain(`fd3:X-N8N-API-KEY: ${SYNTHETIC_KEY}`);
  });
});
