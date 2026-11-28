// Fixtures for the signup and purchase receiver tests: owner-side inserts of contacts and opportunities with explicit
// dates, and a JSON client for a route's POST. Synthetic data only (example.test, fictitious +1 555 01xx numbers).
import type { Sql } from "postgres";

export const WEBHOOK_SECRET = "w".repeat(64);

export async function makeContact(sql: Sql, c: { name?: string; email?: string; phone?: string; externalAccountId?: string; signedUpAt?: string } = {}) {
  const [row] = await sql`insert into contacts (display_name, external_account_id, signed_up_at) values (${c.name ?? "[syn] Contacto"}, ${c.externalAccountId ?? null}, ${c.signedUpAt ?? null}) returning id`;
  if (c.email) await sql`insert into contact_identifiers (contact_id, type, value_normalized, is_primary) values (${row.id}, 'email', ${c.email}, true)`;
  if (c.phone) await sql`insert into contact_identifiers (contact_id, type, value_normalized, is_primary) values (${row.id}, 'phone', ${c.phone}, true)`;
  return row.id as string;
}

export async function makeOpportunity(sql: Sql, contactId: string, o: { createdAt: string; stage?: "nueva" | "contactada" | "en_negociacion" | "perdida"; title?: string }) {
  const lost = o.stage === "perdida";
  const [row] = await sql`
    insert into opportunities (contact_id, title, stage, created_at, lost_at, lost_reason)
    values (${contactId}, ${o.title ?? "[syn] Oportunidad"}, ${o.stage ?? "nueva"}, ${o.createdAt}, ${lost ? o.createdAt : null}, ${lost ? "[syn] Sin presupuesto" : null})
    returning id`;
  return row.id as string;
}

export function jsonClient(post: (request: Request) => Promise<Response>, path: string) {
  return async (body: unknown, init: { token?: string | null; contentType?: string } = {}) => {
    const headers: Record<string, string> = { "content-type": init.contentType ?? "application/json" };
    if (init.token !== null) headers.authorization = `Bearer ${init.token ?? WEBHOOK_SECRET}`;
    const res = await post(new Request(`http://localhost${path}`, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) }));
    return { http: res.status, body: (await res.json()) as Record<string, unknown> };
  };
}
