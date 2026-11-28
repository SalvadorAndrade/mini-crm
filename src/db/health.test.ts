import { createServer, type Server, type Socket } from "node:net";
import postgres from "postgres";
import { afterEach, describe, expect, it } from "vitest";
import { probeDatabase } from "./health";
import { getDbOptions } from "./options";

const never = () => new Promise<never>(() => {});

describe("probeDatabase", () => {
  it("reports ok when the query succeeds", async () => {
    expect(await probeDatabase(async () => [{ "?column?": 1 }], 100)).toBe("ok");
  });

  it("reports error for rejected and synchronously thrown failures", async () => {
    expect(await probeDatabase(() => Promise.reject(new Error("boom")), 100)).toBe("error");
    expect(
      await probeDatabase(() => {
        throw new Error("DATABASE_URL is not set");
      }, 100),
    ).toBe("error");
  });

  it("times out on a query that never answers (slow query)", async () => {
    const started = Date.now();
    expect(await probeDatabase(never, 150)).toBe("timeout");
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it("reports timeout when the query answers after the limit", async () => {
    const late = () => new Promise((resolve) => setTimeout(resolve, 500));
    expect(await probeDatabase(late, 100)).toBe("timeout");
  });

  describe("against a server that accepts TCP but never speaks PostgreSQL (slow connection)", () => {
    let server: Server | undefined;
    const sockets = new Set<Socket>();

    afterEach(async () => {
      sockets.forEach((s) => s.destroy());
      await new Promise((resolve) => server?.close(resolve));
    });

    it("times out within the limit with the real driver", async () => {
      server = createServer((socket) => {
        sockets.add(socket);
      });
      await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
      const { port } = server.address() as { port: number };
      const sql = postgres(`postgres://synthetic:synthetic@127.0.0.1:${port}/synthetic`, {
        ...getDbOptions({ DB_PREPARE: "false", DB_POOL_MAX: "1" }),
        onnotice: () => {},
      });
      const started = Date.now();
      expect(await probeDatabase(() => sql`select 1`, 300)).toBe("timeout");
      expect(Date.now() - started).toBeLessThan(1500);
      await sql.end({ timeout: 0 });
    });
  });
});
