// Local/CI only: behavioural check of the Sprint 003 privileges on the `supabase start` database (sprint-003.md §5.4),
// including the Sprint 004 writes (follow-ups, closing, reopening) after migration 0003.
// Every write runs in a transaction that is rolled back, so nothing is left behind. Refuses anything but loopback.
import postgres from "postgres";

const adminUrl = process.env.SUPABASE_LOCAL_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const appUrl = process.env.SUPABASE_LOCAL_APP_DB_URL ?? "postgresql://crm_poc_app:crm_app_local_only@127.0.0.1:54322/postgres";
for (const url of [adminUrl, appUrl]) {
  if (!/@(127\.0\.0\.1|localhost):/.test(url)) {
    console.error("supabase-app-role-check: refusing a non-loopback database");
    process.exit(1);
  }
}

const ROLLBACK = new Error("rollback");
const TABLES = ["contacts", "contact_identifiers", "opportunities", "activities"];

/** Runs fn in a transaction that never commits. Returns the PostgreSQL error code it raised, or null. */
async function attempt(sql, fn) {
  try {
    await sql.begin(async (tx) => {
      await fn(tx);
      throw ROLLBACK;
    });
  } catch (err) {
    return err === ROLLBACK ? null : (err.code ?? String(err));
  }
  return null;
}

const failures = [];
function expectCode(label, actual, expected) {
  if (actual !== expected) failures.push(`${label}: expected ${expected ?? "success"}, got ${actual ?? "success"}`);
}

/** A permitted write must really change exactly the targeted row: a statement filtered out by RLS also "succeeds". */
function expectOneRow(label, rows, id) {
  if (rows.count !== 1 || rows[0]?.id !== id) {
    throw new Error(`crm_poc_app ${label}: expected exactly 1 row, got ${rows.count}`);
  }
  if ("version" in rows[0] && rows[0].version !== 2) throw new Error(`crm_poc_app ${label}: version not bumped`);
}

const admin = postgres(adminUrl, { max: 1, onnotice: () => {} });
const app = postgres(appUrl, { max: 1, onnotice: () => {} });
try {
  expectCode(
    "crm_poc_app writes contacts, identifiers, opportunities and activities",
    await attempt(app, async (tx) => {
      const [c] = await tx`insert into contacts (display_name) values ('[syn] check') returning id`;
      const [i] = await tx`insert into contact_identifiers (contact_id, type, value_normalized, is_primary)
        values (${c.id}, 'email', ${`check.${Date.now()}@example.test`}, true) returning id`;
      expectOneRow(
        "UPDATE contacts",
        await tx`update contacts set company = '[syn]', version = version + 1 where id = ${c.id} returning id, version`,
        c.id,
      );
      const [o] = await tx`insert into opportunities (contact_id, title) values (${c.id}, '[syn] check') returning id`;
      expectOneRow(
        "UPDATE opportunities",
        await tx`update opportunities set stage = 'contactada', version = version + 1 where id = ${o.id} returning id, version`,
        o.id,
      );
      await tx`insert into activities (opportunity_id, kind, type) values (${o.id}, 'system', 'created')`;
      expectOneRow("DELETE contact_identifiers", await tx`delete from contact_identifiers where id = ${i.id} returning id`, i.id);
      const [n] = await tx`select count(*)::int as n from activities where opportunity_id = ${o.id}`;
      if (n.n !== 1) throw new Error("activity not visible to crm_poc_app (RLS)");
      const [after] = await tx`select (select version from contacts where id = ${c.id}) as contact_version,
        (select stage from opportunities where id = ${o.id}) as stage,
        (select count(*)::int from contact_identifiers where id = ${i.id}) as identifiers`;
      if (after.contact_version !== 2 || after.stage !== "contactada" || after.identifiers !== 0) {
        throw new Error(`writes not visible to crm_poc_app: ${JSON.stringify(after)}`);
      }
    }),
    null,
  );
  // Sprint 004 (sprint-004.md §5.5): follow-up, next date, closing and reopening with the same privileges and RLS.
  expectCode(
    "crm_poc_app registers a follow-up, sets the next date, closes as perdida and reopens",
    await attempt(app, async (tx) => {
      const [c] = await tx`insert into contacts (display_name) values ('[syn] check 004') returning id`;
      const [o] = await tx`insert into opportunities (contact_id, title) values (${c.id}, '[syn] check 004') returning id`;
      await tx`insert into activities (opportunity_id, kind, type, body) values (${o.id}, 'manual', 'llamada', '[syn] seguimiento')`;
      expectOneRow(
        "UPDATE follow-up",
        await tx`update opportunities set last_followup_at = now(), next_contact_at = now() + interval '1 day', version = version + 1
          where id = ${o.id} returning id, version`,
        o.id,
      );
      await tx`update opportunities set stage = 'perdida', lost_reason = '[syn] motivo', lost_at = now(), next_contact_at = null where id = ${o.id}`;
      await tx`insert into activities (opportunity_id, kind, type, body) values (${o.id}, 'system', 'closed_lost', '[syn] motivo')`;
      await tx`update opportunities set stage = 'contactada', lost_reason = null, lost_at = null where id = ${o.id}`;
      await tx`insert into activities (opportunity_id, kind, type, body) values (${o.id}, 'system', 'reopened', '[syn] nota')`;
      const [after] = await tx`select stage, last_followup_at is not null as followed, (select count(*)::int from activities where opportunity_id = ${o.id}) as n
        from opportunities where id = ${o.id}`;
      if (after.stage !== "contactada" || !after.followed || after.n !== 3) throw new Error(`Sprint 004 writes not visible: ${JSON.stringify(after)}`);
    }),
    null,
  );
  expectCode("crm_poc_app UPDATE activities", await attempt(app, (tx) => tx`update activities set body = null where false`), "42501");
  expectCode("crm_poc_app DELETE activities", await attempt(app, (tx) => tx`delete from activities where false`), "42501");
  expectCode("crm_poc_app DELETE contacts", await attempt(app, (tx) => tx`delete from contacts where false`), "42501");
  expectCode("crm_poc_app DELETE opportunities", await attempt(app, (tx) => tx`delete from opportunities where false`), "42501");
  expectCode("crm_poc_app TRUNCATE activities", await attempt(app, (tx) => tx`truncate activities`), "42501");

  for (const role of ["anon", "authenticated", "service_role"]) {
    for (const table of TABLES) {
      expectCode(
        `${role} SELECT ${table}`,
        await attempt(admin, async (tx) => {
          await tx.unsafe(`set local role ${role}`);
          await tx.unsafe(`select 1 from public.${table} limit 0`);
        }),
        "42501",
      );
      expectCode(
        `${role} INSERT ${table}`,
        await attempt(admin, async (tx) => {
          await tx.unsafe(`set local role ${role}`);
          await tx.unsafe(`insert into public.${table} default values`);
        }),
        "42501",
      );
    }
  }

  expectCode(
    "owner UPDATE activities (immutability trigger)",
    await attempt(admin, async (tx) => {
      const [c] = await tx`insert into contacts (display_name) values ('[syn] check') returning id`;
      const [o] = await tx`insert into opportunities (contact_id, title) values (${c.id}, '[syn] check') returning id`;
      await tx`insert into activities (opportunity_id, kind, type) values (${o.id}, 'system', 'created')`;
      await tx`update activities set metadata = '{}' where opportunity_id = ${o.id}`;
    }),
    "23001",
  );
  expectCode(
    "owner TRUNCATE activities (immutability trigger)",
    await attempt(admin, (tx) => tx`truncate activities`),
    "23001",
  );
} finally {
  await Promise.all([admin.end(), app.end()]);
}

if (failures.length) {
  console.error(`supabase-app-role-check: FAIL\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log("supabase-app-role-check: OK");
