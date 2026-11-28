// Controlled purge of [syn-demo] data (sprint-004.md §5.7, D-004-8; procedure in docs/operations/purga-datos-demo.md).
// Loopback databases only: it is not used on hosted Supabase. Runs as the table owner (it disables the immutability
// trigger inside its transaction); crm_poc_app cannot. Dry run by default: it validates and prints the counts; it only
// deletes with --confirm=<counts> equal to those of the dry run.
// Usage: PURGE_DEMO_DB_URL=postgres://owner@127.0.0.1/… node scripts/purge-demo.mjs [--confirm=2c-12o-30a-4i]
import { readFileSync } from "node:fs";
import postgres from "postgres";

const url = process.env.PURGE_DEMO_DB_URL;
const confirmArg = process.argv.find((a) => a.startsWith("--confirm="))?.slice("--confirm=".length);
if (!url) {
  console.error("purge-demo: PURGE_DEMO_DB_URL is required");
  process.exit(1);
}
if (!/@(127\.0\.0\.1|localhost)(:\d+)?\//.test(url)) {
  console.error("purge-demo: refusing a non-loopback database");
  process.exit(1);
}

const MARK = "[syn-demo]%";
const fail = (message) => {
  throw Object.assign(new Error(message), { purge: true });
};

/** Counts of the marked set and the checks that it is self-contained and synthetic. */
async function inspect(tx) {
  const [c] = await tx`
    with dc as (select id from contacts where display_name like ${MARK}),
         dop as (select id, title from opportunities where contact_id in (select id from dc))
    select (select count(*)::int from dc) as contacts,
           (select count(*)::int from dop) as opportunities,
           (select count(*)::int from activities where opportunity_id in (select id from dop)) as activities,
           (select count(*)::int from contact_identifiers where contact_id in (select id from dc)) as identifiers,
           (select count(*)::int from dop where title not like ${MARK}) as unmarked_opportunities,
           (select count(*)::int from contact_identifiers where contact_id in (select id from dc)
              and not ((type = 'email' and value_normalized like '%@example.test') or (type = 'phone' and value_normalized like '+5255000%'))) as real_identifiers,
           (select count(*)::int from opportunities where title like ${MARK} and contact_id not in (select id from dc)) as orphan_marked`;
  if (c.unmarked_opportunities) fail(`${c.unmarked_opportunities} opportunity(ies) of [syn-demo] contacts are not marked; nothing deleted`);
  if (c.real_identifiers) fail(`${c.real_identifiers} identifier(s) of [syn-demo] contacts are not synthetic; nothing deleted`);
  if (c.orphan_marked) fail(`${c.orphan_marked} [syn-demo] opportunity(ies) belong to unmarked contacts; nothing deleted`);
  return `${c.contacts}c-${c.opportunities}o-${c.activities}a-${c.identifiers}i`;
}

const sql = postgres(url, { max: 1, onnotice: () => {} });
let code = 0;
try {
  if (!confirmArg) {
    const counts = await sql.begin((tx) => inspect(tx));
    console.log(`purge-demo: dry run OK, nothing deleted. To delete exactly this set run with --confirm=${counts}`);
  } else {
    await sql.begin(async (tx) => {
      const counts = await inspect(tx);
      if (counts !== confirmArg) fail(`counts changed or do not match (now ${counts}, confirmed ${confirmArg}); nothing deleted`);
      await tx.unsafe(readFileSync("docs/operations/sql/purge-demo.sql", "utf8"));
      const [after] = await tx`select (select count(*)::int from contacts where display_name like ${MARK})
          + (select count(*)::int from opportunities where title like ${MARK}) as left,
        (select count(*)::int from pg_trigger where tgrelid = 'public.activities'::regclass
          and tgname in ('activities_immutable', 'activities_no_truncate') and tgenabled <> 'D') as triggers`;
      if (after.left !== 0 || after.triggers !== 2) fail(`post-check failed: ${JSON.stringify(after)}; rolled back`);
      console.log(`purge-demo: deleted ${counts}; immutability triggers enabled`);
    });
  }
} catch (err) {
  console.error(`purge-demo: ${err.purge ? err.message : `error, rolled back: ${err.message}`}`);
  code = 1;
} finally {
  await sql.end();
}
process.exit(code);
