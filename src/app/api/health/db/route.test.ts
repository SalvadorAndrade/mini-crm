import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const execute = vi.fn();
vi.mock("@/db/client", () => ({
  getDb: async () => ({ execute }),
  isDbConfigured: () => Boolean(process.env.DATABASE_URL),
}));

const { GET } = await import("./route");

const SECRET_URL = "postgres://app_user:s3cr3t-pass@db.internal.example:6543/postgres";
const FORBIDDEN = [/postgres:\/\//, /s3cr3t/, /app_user/, /internal\.example/, /6543/, /DATABASE_URL/, /at .+:\d+:\d+/];

function expectClean(text: string) {
  for (const pattern of FORBIDDEN) expect(text).not.toMatch(pattern);
}

describe("GET /api/health/db", () => {
  let log: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("DATABASE_URL", SECRET_URL);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
    execute.mockReset();
    log.mockRestore();
  });

  const logged = () => log.mock.calls.flat().map(String).join("\n");

  it("returns 200 {status: ok} when the database answers", async () => {
    execute.mockResolvedValue([{ "?column?": 1 }]);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ status: "ok" });
    expect(log).not.toHaveBeenCalled();
  });

  it("logs only a recognized driver code, never connection details", async () => {
    const err = Object.assign(new Error(`connect ECONNREFUSED db.internal.example:6543 (${SECRET_URL})`), {
      code: "ECONNREFUSED",
    });
    execute.mockRejectedValue(err);
    const res = await GET();
    expect(res.status).toBe(503);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.text();
    expect(JSON.parse(body)).toEqual({ status: "unavailable" });
    expectClean(body);
    expect(logged()).toBe("health/db: error code=ECONNREFUSED");
    expectClean(logged());
  });

  it("recognizes PostgreSQL authentication failures without exposing messages", async () => {
    execute.mockRejectedValue(Object.assign(new Error(`password failed: ${SECRET_URL}`), { code: "28P01" }));
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "unavailable" });
    expect(logged()).toBe("health/db: error code=28P01");
    expectClean(logged());
  });

  it("rejects unknown or attacker-controlled error codes", async () => {
    execute.mockRejectedValue(Object.assign(new Error("private message"), { code: SECRET_URL }));
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "unavailable" });
    expect(logged()).toBe("health/db: error code=UNKNOWN");
    expectClean(logged());
  });

  it("returns 503 within the 2 s limit when the query or connection hangs", async () => {
    vi.useFakeTimers();
    execute.mockReturnValue(new Promise(() => {}));
    const pending = GET();
    await vi.advanceTimersByTimeAsync(2000);
    const res = await pending;
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "unavailable" });
    expect(logged()).toBe("health/db: timeout");
  });

  it("does not answer 200 just before the limit if the database is still silent", async () => {
    vi.useFakeTimers();
    execute.mockReturnValue(new Promise(() => {}));
    let settled = false;
    const pending = GET().then((r) => {
      settled = true;
      return r;
    });
    await vi.advanceTimersByTimeAsync(1999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect((await pending).status).toBe(503);
  });

  it("returns 503 without touching the driver when DATABASE_URL is not configured", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "unavailable" });
    expect(execute).not.toHaveBeenCalled();
    expect(logged()).toBe("health/db: not_configured");
  });
});
