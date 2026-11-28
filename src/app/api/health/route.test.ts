import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

describe("GET /api/health", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("returns 200 with exactly {status: ok}", async () => {
    const res = GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("does not expose version, time or environment values", async () => {
    vi.stubEnv("APP_VERSION", "test-sha");
    vi.stubEnv("DATABASE_URL", "postgres://user:secret@localhost:5432/db");
    const text = await GET().text();
    expect(text).toBe('{"status":"ok"}');
  });
});
