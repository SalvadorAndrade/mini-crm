// S001-AC-05: public surface exposes no credentials, connection details, internal paths, traces or build internals.
import { expect, test, type APIResponse } from "@playwright/test";

const FORBIDDEN: RegExp[] = [
  /postgres(ql)?:\/\//i,
  /DATABASE_URL|POSTGRES_(USER|PASSWORD|DB)|DB_PREPARE|DB_POOL_MAX|SUPABASE_PUBLISHABLE_KEY|sb_secret_|service_role/,
  /\/Users\/|\/home\/runner|\/app\/src|node_modules/,
  /\bat [\w.<>]+ \(.+:\d+:\d+\)/,
  /Sprint 0\d\d|bootstrap/i,
];

async function expectSafe(res: APIResponse) {
  const headers = res.headers();
  expect(headers["x-powered-by"]).toBeUndefined();
  expect(headers["x-robots-tag"]).toContain("noindex");
  const text = await res.text();
  for (const pattern of FORBIDDEN) expect(text, `matches ${pattern}`).not.toMatch(pattern);
  return text;
}

test("home page", async ({ request }) => {
  const res = await request.get("/");
  expect(res.status()).toBe(200);
  await expectSafe(res);
});

test("/api/health returns only status", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toBe("no-store");
  expect(JSON.parse(await expectSafe(res))).toEqual({ status: "ok" });
});

test("/api/health/db returns only status, available or not", async ({ request }) => {
  const res = await request.get("/api/health/db");
  expect([200, 503]).toContain(res.status());
  expect(res.headers()["cache-control"]).toBe("no-store");
  const body = JSON.parse(await expectSafe(res));
  expect(body).toEqual({ status: res.status() === 200 ? "ok" : "unavailable" });
});

for (const source of ["crisp", "signup", "purchase"]) {
  test(`/api/webhooks/${source} without a credential has no effect and returns only a status code`, async ({ request }) => {
    const res = await request.post(`/api/webhooks/${source}`, { data: { schema_version: "1" } });
    // 401 when the token is configured, 503 when it is not; never a session redirect or details.
    expect([401, 503]).toContain(res.status());
    expect(res.headers()["cache-control"]).toBe("no-store");
    expect(JSON.parse(await expectSafe(res))).toEqual({ status: res.status() === 401 ? "unauthorized" : "unavailable" });
    expect((await request.get(`/api/webhooks/${source}`)).status()).toBe(405);
  });
}

test("unknown routes do not leak internals", async ({ request }) => {
  const res = await request.get("/api/does-not-exist");
  expect(res.status()).toBe(404);
  await expectSafe(res);
});

test("client bundles do not ship source maps", async ({ page, request }) => {
  const scripts: string[] = [];
  page.on("response", (r) => {
    if (r.request().resourceType() === "script" && r.url().includes("/_next/static/")) scripts.push(r.url());
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(scripts.length).toBeGreaterThan(0);
  for (const url of scripts) {
    const js = await request.get(url);
    expect(await js.text()).not.toMatch(/sourceMappingURL=/);
    expect((await request.get(`${url}.map`)).status()).toBe(404);
  }
});
