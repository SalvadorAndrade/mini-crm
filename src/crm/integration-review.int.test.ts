// Admin view of integration events (Sprint 012) as the least-privilege role crm_app_test: only `needs_review` events,
// newest first with their links; the latest 50 failures without key hashes or payloads.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { openAppTestDb } from "../../test/db";
import { FAILURE_LIMIT, recentFailures, reviewEvents } from "./integration-review";

const t = openAppTestDb();
afterAll(() => t.close());
beforeEach(() => t.reset());

const SHA = "0".repeat(64);

async function event(key: string, status: "processed" | "needs_review", reason: string | null, minutesAgo: number, contactId: string | null = null) {
  await t.sql`insert into integration_events (source, idempotency_key, schema_version, status, payload_minimized, payload_sha256, review_reason, received_at, contact_id)
    values ('purchase', ${key}, '1', ${status}, '{}'::jsonb, ${SHA}, ${reason}, now() - make_interval(mins => ${minutesAgo}), ${contactId})`;
}

describe("reviewEvents", () => {
  it("lists only needs_review events, newest first, with the contact name", async () => {
    const [c] = await t.sql`insert into contacts (display_name) values ('[syn] Cliente') returning id`;
    await event("k1", "needs_review", "missing_occurred_at", 30, c.id);
    await event("k2", "processed", null, 10);
    await event("k3", "needs_review", "identity_conflict", 5);
    const review = await reviewEvents(t.app);
    expect(review.total).toBe(2);
    expect(review.rows.map((r) => [r.reviewReason, r.contactName])).toEqual([
      ["identity_conflict", null],
      ["missing_occurred_at", "[syn] Cliente"],
    ]);
    expect(Object.keys(review.rows[0])).not.toEqual(expect.arrayContaining(["payloadMinimized", "idempotencyKey"]));
  });

  it("is empty without events to review", async () => {
    await event("k1", "processed", null, 1);
    expect(await reviewEvents(t.app)).toEqual({ total: 0, rows: [] });
  });
});

describe("recentFailures", () => {
  it("returns the latest 50, newest first, without the key hash", async () => {
    await t.sql`insert into integration_failures (source, idempotency_key_hash, http_status, error_code, at)
      select 'signup', ${SHA}, 400, 'invalid_payload', now() - make_interval(mins => g) from generate_series(1, 60) g`;
    const rows = await recentFailures(t.app);
    expect(rows).toHaveLength(FAILURE_LIMIT);
    expect(rows[0].at.getTime()).toBeGreaterThan(rows[49].at.getTime());
    expect(Object.keys(rows[0]).sort()).toEqual(["at", "errorCode", "httpStatus", "id", "source"]);
  });
});
