// Synthetic demo data for the follow-up lists (sprint-004.md §5.6, AC-OPS-03, D-004-8). Explicit only: never run by
// deploys, migrations or CI (except its own test). Loopback databases only in Sprint 004: it is not used on hosted
// Supabase. Connects with the application role (crm_poc_app locally); dates are relative to the database's now().
// Usage: SEED_DEMO_DB_URL=postgres://… node scripts/seed-demo.mjs [--confirm]
import postgres from "postgres";

const url = process.env.SEED_DEMO_DB_URL;
const confirm = process.argv.includes("--confirm");
if (!url) {
  console.error("seed-demo: SEED_DEMO_DB_URL is required");
  process.exit(1);
}
if (!/@(127\.0\.0\.1|localhost)(:\d+)?\//.test(url)) {
  console.error("seed-demo: refusing a non-loopback database");
  process.exit(1);
}

const MARK = "[syn-demo]";
// [title, stage, created, next, followup] — intervals relative to now(); null = none. Expected lists in the comment.
const CASES = [
  ["Vencida hace 1 minuto", "nueva", "-2 days", "-1 minute", null], // vencidas
  ["Vencida hace 3 días", "contactada", "-5 days", "-3 days", "-4 days"], // vencidas
  ["Abandonada sin seguimientos", "nueva", "-15 days", null, null], // abandonadas, sin programar
  ["Abandonada con seguimiento de hace 15 días", "contactada", "-20 days", null, "-15 days"], // abandonadas, sin programar
  ["En el límite: le falta 1 minuto para abandonarse", "nueva", "-336 hours 1 minute", null, null], // sin programar
  ["Pendiente en 2 días", "en_negociacion", "-3 days", "2 days", "-1 day"], // pendientes
  ["Pendiente mañana", "contactada", "-1 day", "1 day", null], // pendientes
  ["Sin programar", "nueva", "-1 day", null, null], // sin programar
  ["Vencida y abandonada", "en_negociacion", "-20 days", "-2 days", null], // vencidas, abandonadas
  ["Vencida en negociación", "en_negociacion", "-6 days", "-6 hours", "-2 days"], // vencidas
  ["Pendiente y abandonada", "contactada", "-30 days", "3 days", "-16 days"], // pendientes, abandonadas
  ["Perdida", "perdida", "-10 days", null, "-9 days"], // ninguna
];

const sql = postgres(url, { max: 1, onnotice: () => {} });
try {
  const [{ n }] = await sql`select count(*)::int as n from contacts where display_name like ${`${MARK}%`}`;
  if (n > 0) {
    console.log(`seed-demo: ${MARK} data already present (${n} contacts); nothing inserted`);
  } else if (!confirm) {
    console.log(`seed-demo: dry run, ${CASES.length} opportunities would be inserted; add --confirm to write`);
  } else {
    await sql.begin(async (tx) => {
      const contactsIds = [];
      for (const [i, name] of ["Ana Demo", "Grupo Demo"].entries()) {
        const [c] = await tx`insert into contacts (display_name, company, created_at) values (${`${MARK} ${name}`}, ${`${MARK} Empresa ${i + 1}`}, now() - interval '30 days') returning id`;
        await tx`insert into contact_identifiers (contact_id, type, value_normalized, is_primary, source) values
          (${c.id}, 'email', ${`demo.${i + 1}@example.test`}, true, 'demo'),
          (${c.id}, 'phone', ${`+5255000001${String(i + 1).padStart(2, "0")}`}, true, 'demo')`;
        contactsIds.push(c.id);
      }
      for (const [i, [title, stage, created, next, followup]] of CASES.entries()) {
        const lost = stage === "perdida";
        const [o] = await tx`
          insert into opportunities (contact_id, title, stage, created_at, updated_at, next_contact_at, last_followup_at, lost_reason, lost_at)
          values (${contactsIds[i % 2]}, ${`${MARK} ${title}`}, ${stage}, now() + ${created}::interval, now() + ${created}::interval,
            now() + ${next}::interval, now() + ${followup}::interval, ${lost ? `${MARK} Motivo de ejemplo` : null}, now() + ${lost ? "-8 days" : null}::interval)
          returning id`;
        await tx`insert into activities (opportunity_id, kind, type, metadata, occurred_at) values (${o.id}, 'system', 'created', '{"source":"manual"}', now() + ${created}::interval)`;
        if (followup) {
          await tx`insert into activities (opportunity_id, kind, type, body, occurred_at) values (${o.id}, 'manual', 'llamada', ${`${MARK} Seguimiento de ejemplo`}, now() + ${followup}::interval)`;
        }
        if (lost) {
          await tx`insert into activities (opportunity_id, kind, type, body, metadata, occurred_at) values (${o.id}, 'system', 'closed_lost', ${`${MARK} Motivo de ejemplo`}, '{"from":"contactada"}', now() - interval '8 days')`;
        }
      }
    });
    console.log(`seed-demo: inserted 2 contacts and ${CASES.length} opportunities marked ${MARK}`);
  }
} finally {
  await sql.end();
}
