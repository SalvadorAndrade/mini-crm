// schema-contract (D-004-14, sprint-004.md §5.8): the migrated database matches, object by object, the definitions cited
// in docs/architecture/modelo-datos.md for Sprint 004. Read-only catalog queries, run as the least-privilege test role.
import { afterAll, describe, expect, it } from "vitest";
import { openAppTestDb } from "../../test/db";

const t = openAppTestDb();
afterAll(() => t.close());

const OPEN = "ARRAY['nueva'::opportunity_stage, 'contactada'::opportunity_stage, 'en_negociacion'::opportunity_stage]";

describe("schema-contract (Sprint 004)", () => {
  it("opportunities has the follow-up and closing columns", async () => {
    const rows = await t.appSql`select column_name, data_type, is_nullable from information_schema.columns
      where table_schema = 'public' and table_name = 'opportunities'
        and column_name in ('next_contact_at', 'last_followup_at', 'lost_reason', 'lost_at', 'won_at') order by column_name`;
    expect(rows.map((r) => [r.column_name, r.data_type, r.is_nullable])).toEqual([
      ["last_followup_at", "timestamp with time zone", "YES"],
      ["lost_at", "timestamp with time zone", "YES"],
      ["lost_reason", "text", "YES"],
      ["next_contact_at", "timestamp with time zone", "YES"],
      ["won_at", "timestamp with time zone", "YES"],
    ]);
  });

  it("CHECK constraints have the documented names and definitions", async () => {
    const rows = await t.appSql`select conname, pg_get_constraintdef(oid) as def from pg_constraint
      where contype = 'c' and conrelid in ('public.opportunities'::regclass, 'public.activities'::regclass)
        and conname in ('opportunities_lost_check', 'opportunities_not_lost_check', 'opportunities_won_check',
          'opportunities_closed_next_contact_check', 'activities_kind_type_check', 'activities_body_check')
      order by conname`;
    const defs = Object.fromEntries(rows.map((r) => [r.conname, r.def.replace(/\s+/g, " ")]));
    expect(Object.keys(defs)).toHaveLength(6);
    expect(defs.opportunities_lost_check).toContain("stage <> 'perdida'::opportunity_stage");
    expect(defs.opportunities_lost_check).toMatch(/char_length\(btrim\(lost_reason\)\) >= 1\) AND \(char_length\(btrim\(lost_reason\)\) <= 500/);
    expect(defs.opportunities_not_lost_check).toContain("(lost_at IS NULL) AND (lost_reason IS NULL)");
    expect(defs.opportunities_won_check).toContain("(stage <> 'ganada'::opportunity_stage) OR (won_at IS NOT NULL)");
    expect(defs.opportunities_closed_next_contact_check).toContain(`(stage = ANY (${OPEN})) OR (next_contact_at IS NULL)`);
    expect(defs.activities_kind_type_check).toContain("ARRAY['nota'::text, 'llamada'::text, 'correo'::text, 'mensaje'::text, 'reunion'::text, 'otra'::text]");
    expect(defs.activities_body_check).toMatch(/'reopened'::text.*<= 2000.*'closed_lost'::text.*<= 500.*ELSE \(body IS NULL\)/);
  });

  it("partial indexes for the follow-up lists, including their WHERE", async () => {
    const rows = await t.appSql`select indexname, indexdef from pg_indexes
      where schemaname = 'public' and indexname in ('opportunities_open_next_contact_idx', 'opportunities_open_followup_ref_idx') order by indexname`;
    expect(Object.fromEntries(rows.map((r) => [r.indexname, r.indexdef]))).toEqual({
      opportunities_open_followup_ref_idx: `CREATE INDEX opportunities_open_followup_ref_idx ON public.opportunities USING btree (COALESCE(last_followup_at, created_at), id) WHERE (stage = ANY (${OPEN}))`,
      opportunities_open_next_contact_idx: `CREATE INDEX opportunities_open_next_contact_idx ON public.opportunities USING btree (next_contact_at, id) WHERE ((stage = ANY (${OPEN})) AND (next_contact_at IS NOT NULL))`,
    });
  });

  it("activity_type values in order and the immutability triggers enabled", async () => {
    const values = await t.appSql`select enumlabel from pg_enum where enumtypid = 'activity_type'::regtype order by enumsortorder`;
    expect(values.map((v) => v.enumlabel)).toEqual([
      "created",
      "stage_changed",
      "owner_changed",
      "nota",
      "llamada",
      "correo",
      "mensaje",
      "reunion",
      "otra",
      "next_contact_changed",
      "closed_lost",
      "reopened",
      "signed_up",
      "purchase_attributed",
    ]);
    const triggers = await t.appSql`select tgname, tgenabled from pg_trigger where tgrelid = 'public.activities'::regclass and not tgisinternal order by tgname`;
    expect(triggers.map((r) => [r.tgname, r.tgenabled])).toEqual([
      ["activities_immutable", "O"],
      ["activities_no_truncate", "O"],
    ]);
  });
});
