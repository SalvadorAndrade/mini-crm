// Loads the allowlist from ALLOWLIST (comma-separated "email:role") into DATABASE_URL. Run explicitly, never in deploys.
// Addresses come only from the secure environment (P-01); they are never committed, printed or logged.
import postgres from "postgres";

const url = process.env.DATABASE_URL;
const raw = process.env.ALLOWLIST;
if (!url || !raw) {
  console.error("DATABASE_URL and ALLOWLIST are required");
  process.exit(1);
}

const entries = raw
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean)
  .map((item) => {
    const [email, role = "user"] = item.split(":").map((p) => p.trim());
    if (!/^[^@\s]+@[^@\s]+$/.test(email) || !["admin", "user"].includes(role)) {
      console.error("ALLOWLIST has an invalid entry (expected email:role with role admin|user)");
      process.exit(1);
    }
    return { email: email.toLowerCase(), role };
  });

const sql = postgres(url, { max: 1, onnotice: () => {} });
try {
  for (const { email, role } of entries) {
    // Idempotent: existing users keep their auth_user_id link; role is updated, active is not forced back on.
    await sql`insert into users (id, email, role) values (${crypto.randomUUID()}, ${email}, ${role})
              on conflict (email) do update set role = excluded.role`;
  }
  console.log(`allowlist: ${entries.length} entr${entries.length === 1 ? "y" : "ies"} applied`);
} finally {
  await sql.end();
}
