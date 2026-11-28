// Sprint 003: contacts, opportunities, pipeline and «Cargar más» against the Docker app, the local Supabase stack and the
// least-privilege role crm_poc_app with RLS. Runs as the `crm` phase of scripts/auth-e2e.sh, after `after-restart` and
// before `shell` (whose logout revokes the session), reusing user ONE and its password. Synthetic data only.
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { expectNoAxeViolations, expectNoHorizontalScroll, snapshot, VIEWPORTS } from "./a11y";

const RUN = process.env.E2E_RUN_ID ?? "local";
const ONE = `one.${RUN}@example.test`;
const PASSWORD = "Owner-chosen-password-1-new";
const ADMIN_DB = process.env.E2E_ADMIN_DB_URL;

test.skip(process.env.E2E_PHASE !== "crm", "runs inside scripts/auth-e2e.sh (crm phase)");
test.describe.configure({ mode: "serial" });

const sql = ADMIN_DB ? postgres(ADMIN_DB, { max: 1, onnotice: () => {} }) : undefined;
test.afterAll(async () => sql?.end());

const CONTACT = `[syn] Ana ${RUN}`;
// A CI retry re-runs the whole serial group against the same database: unique identifiers include the attempt.
let TRY = 0;
const SUFFIX = String((Number(RUN) || 0) % 10000).padStart(4, "0");
const email = () => `ana.${RUN}.${TRY}@example.test`;
const editedEmail = () => `ana.editada.${RUN}.${TRY}@example.test`;
const OWNER = `[syn] Responsable ${RUN}`;
const TITLE = `[syn] Plan anual ${RUN}`;
let contactUrl = "";
let opportunityUrl = "";

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(ONE);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await Promise.all([page.waitForURL(/\/app$/), page.getByRole("button", { name: "Entrar" }).click()]);
}

const column = (page: Page, stage: string) => page.locator(`section[data-stage="${stage}"]`);

test.beforeAll(async ({}, info) => {
  TRY = info.retry;
  // A second active user to assign (no login needed).
  await sql!`insert into public.users (id, email, name, role) values (gen_random_uuid()::text, ${`owner.${RUN}@example.test`}, ${OWNER}, 'user')
             on conflict (email) do nothing`;
});

test("contacts: create with normalized identifiers, then a duplicate email is rejected with a link to the owner", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Contactos" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Contactos" })).toBeVisible();
  await page.getByRole("link", { name: "Nuevo contacto" }).click();
  await page.getByLabel("Nombre").fill(CONTACT);
  await page.getByLabel("Empresa").fill("[syn] Ejemplo SA");
  await page.getByLabel("Correo").fill(`  ${email().toUpperCase()} `);
  await page.getByLabel("Teléfono").fill(`+52 1 55 00${TRY}0 ${SUFFIX}`);
  await expectNoAxeViolations(page);
  await Promise.all([page.waitForURL(/\/app\/contactos\/[0-9a-f-]{36}$/), page.getByRole("button", { name: "Guardar" }).click()]);
  contactUrl = page.url();
  await expect(page.getByRole("heading", { level: 1, name: CONTACT })).toBeVisible();
  await expect(page.getByText(email())).toBeVisible();
  await expect(page.getByText(/^\+5255\d{8}$/)).toBeVisible();
  await expectNoAxeViolations(page);
  await snapshot(page, "contact-detail-1440");

  await page.goto("/app/contactos/nuevo");
  await page.getByLabel("Nombre").fill(`[syn] Otra ${RUN}`);
  await page.getByLabel("Correo").fill(email());
  await page.getByRole("button", { name: "Guardar" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "ya pertenece a otro contacto" });
  await expect(alert).toBeVisible();
  await expect(alert.getByRole("link", { name: `Ver contacto ${CONTACT}` })).toHaveAttribute("href", new URL(contactUrl).pathname);
  await expect(page.getByLabel("Correo")).toHaveAttribute("aria-invalid", "true");
  await expectNoAxeViolations(page);
  await snapshot(page, "contact-duplicate-1440");

  await page.goto(`/app/contactos?q=${encodeURIComponent(email())}`);
  await expect(page.getByRole("table").getByRole("link", { name: CONTACT })).toBeVisible();
  // Sprint 014, T9: created just now → today's date in Mexico City and «hoy».
  const registered = page.getByRole("table").locator("tr", { hasText: CONTACT }).locator("td[data-registered]");
  await expect(registered).toContainText("hoy");
  await expect(registered.locator("time")).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}T/);
  await expect(page.getByRole("columnheader", { name: "Registrado" })).toBeVisible();
  await expectNoAxeViolations(page);
  await snapshot(page, "contacts-list-1440");
});

test("contacts: edit email and phone from the UI; the normalized values persist (S003-AC-01)", async ({ page }) => {
  const newEmail = editedEmail();
  const newPhone = `+525500${TRY}1${SUFFIX}`;
  const id = new URL(contactUrl).pathname.split("/").at(-1)!;
  const [before] = await sql!`select version from contacts where id = ${id}`;

  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.goto(contactUrl);
  await page.getByRole("link", { name: "Editar" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Editar contacto" })).toBeVisible();
  await expect(page.getByLabel("Correo")).toHaveValue(email());
  await page.getByLabel("Correo").fill(`  ${newEmail.toUpperCase()} `);
  await page.getByLabel("Teléfono").fill(`(55) 00${TRY}1-${SUFFIX}`);
  await expectNoAxeViolations(page);
  await Promise.all([page.waitForURL(contactUrl), page.getByRole("button", { name: "Guardar cambios" }).click()]);

  // Visible after a full reload, i.e. read back from PostgreSQL through crm_poc_app.
  await page.reload();
  const identifiers = page.locator("section", { has: page.getByRole("heading", { name: "Identificadores" }) });
  await expect(identifiers.getByText(newEmail, { exact: true })).toBeVisible();
  await expect(identifiers.getByText(newPhone, { exact: true })).toBeVisible();
  await expect(identifiers.getByText(email(), { exact: true })).toHaveCount(0);
  const rows = await sql!`select type, value_normalized, is_primary from contact_identifiers where contact_id = ${id} order by type`;
  expect(rows.map((r) => [r.type, r.value_normalized, r.is_primary])).toEqual([
    ["email", newEmail, true],
    ["phone", newPhone, true],
  ]);
  const [after] = await sql!`select version from contacts where id = ${id}`;
  expect(after.version).toBe(before.version + 1);
  // The app writes as the least-privilege role with RLS, not as a PostgreSQL administrator.
  const [role] = await sql!`select rolsuper, rolbypassrls from pg_roles where rolname = 'crm_poc_app'`;
  expect(role).toEqual({ rolsuper: false, rolbypassrls: false });
  const [conn] = await sql!`select count(*)::int as n from pg_stat_activity where usename = 'crm_poc_app'`;
  expect(conn.n).toBeGreaterThan(0);
});

test("contacts: two tabs edit the same version, the second gets a visible conflict and changes nothing (S003-AC-06)", async ({ page, context }) => {
  const id = new URL(contactUrl).pathname.split("/").at(-1)!;
  const [before] = await sql!`select version from contacts where id = ${id}`;
  await login(page);
  const other = await context.newPage();
  await page.goto(`${contactUrl}/editar`);
  await other.goto(`${contactUrl}/editar`);
  for (const tab of [page, other]) await expect(tab.locator('input[name="version"]')).toHaveValue(String(before.version));

  await page.getByLabel("Empresa").fill(`[syn] Primera ${RUN}`);
  await Promise.all([page.waitForURL(contactUrl), page.getByRole("button", { name: "Guardar cambios" }).click()]);
  await expect(page.getByRole("heading", { level: 1, name: CONTACT })).toBeVisible();

  await other.getByLabel("Empresa").fill(`[syn] Segunda ${RUN}`);
  await other.getByLabel("Correo").fill(`segunda.${RUN}@example.test`);
  await other.getByRole("button", { name: "Guardar cambios" }).click();
  const conflict = other.getByRole("alert").filter({ hasText: "Otra persona cambió este contacto" });
  await expect(conflict).toBeVisible();
  await expect(other).toHaveURL(`${contactUrl}/editar`);
  // The rejected values stay in the form so they can be copied after reloading.
  await expect(other.getByLabel("Empresa")).toHaveValue(`[syn] Segunda ${RUN}`);
  await expectNoAxeViolations(other);
  await snapshot(other, "contact-conflict-1440");

  const [after] = await sql!`select company, version from contacts where id = ${id}`;
  expect(after).toEqual({ company: `[syn] Primera ${RUN}`, version: before.version + 1 });
  const [mail] = await sql!`select value_normalized from contact_identifiers where contact_id = ${id} and type = 'email'`;
  expect(mail.value_normalized).toBe(editedEmail());
  await other.goto(contactUrl);
  await expect(other.getByText(`[syn] Primera ${RUN}`).first()).toBeVisible();
  await expect(other.getByText(`[syn] Segunda ${RUN}`)).toHaveCount(0);
  await expect(other.getByText(`segunda.${RUN}@example.test`)).toHaveCount(0);
});

test("opportunity: create from the contact, move, assign, edit; history shows every system activity", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.goto(contactUrl);
  await page.getByRole("link", { name: "Nueva oportunidad" }).click();
  await page.getByLabel("Título").fill(TITLE);
  await expectNoAxeViolations(page);
  await Promise.all([page.waitForURL(/\/app\/oportunidades\/[0-9a-f-]{36}$/), page.getByRole("button", { name: "Crear oportunidad" }).click()]);
  opportunityUrl = page.url();

  await page.goto("/app/pipeline");
  const card = column(page, "nueva").locator("li", { hasText: TITLE });
  await expect(card).toBeVisible();
  await expect(card.getByText("Sin asignar")).toBeVisible();
  await card.getByLabel(`Etapa de ${TITLE}`).selectOption("contactada");
  await Promise.all([page.waitForURL(/\/app\/pipeline$/), card.getByRole("button", { name: "Mover" }).click()]);
  await expect(column(page, "contactada").locator("li").first()).toContainText(TITLE);
  await expect(column(page, "nueva").locator("li", { hasText: TITLE })).toHaveCount(0);

  await page.goto(opportunityUrl);
  const history = page.locator("section", { has: page.getByRole("heading", { name: "Historial" }) });
  await page.getByLabel("Responsable").selectOption({ label: OWNER });
  await page.getByRole("button", { name: "Asignar" }).click();
  // Wait for the assignment to be committed: an edit form opened earlier carries the old version (a real conflict).
  await expect(history).toContainText(`asignó a ${OWNER}`);
  await page.getByRole("link", { name: "Editar" }).click();
  await page.getByLabel("Título").fill(`${TITLE} v2`);
  await Promise.all([page.waitForURL(opportunityUrl), page.getByRole("button", { name: "Guardar cambios" }).click()]);
  await expect(page.getByRole("heading", { level: 1, name: `${TITLE} v2` })).toBeVisible();
  await expect(history.locator("[data-activity-type]")).toHaveCount(3);
  await expect(history).toContainText("creó la oportunidad (origen: manual)");
  await expect(history).toContainText("cambió la etapa de Nueva a Contactada");
  await expect(history).toContainText(`asignó a ${OWNER}`);
  await expectNoAxeViolations(page);
  await snapshot(page, "opportunity-detail-1440");
});

test("persistence: after logging out and back in everything is still there (AC-OPP-01)", async ({ page }) => {
  await login(page);
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await page.waitForURL(/\/login$/);
  await login(page);
  await page.goto(opportunityUrl);
  await expect(page.getByRole("heading", { level: 1, name: `${TITLE} v2` })).toBeVisible();
  await expect(page.getByLabel("Responsable")).toHaveValue(/.+/);
  await page.goto("/app/pipeline?responsable=sin");
  await expect(page.locator("li", { hasText: `${TITLE} v2` })).toHaveCount(0);
});

test("conflict: two tabs edit the same opportunity, the second gets a visible conflict and changes nothing (AC-OPP-06)", async ({ page, context }) => {
  await login(page);
  const other = await context.newPage();
  await page.goto(opportunityUrl);
  await other.goto(opportunityUrl);
  await page.getByLabel("Etapa").selectOption("en_negociacion");
  await page.getByRole("button", { name: "Mover" }).click();
  await expect(page.getByText("En negociación").first()).toBeVisible();
  await other.getByLabel("Responsable").selectOption("");
  await other.getByRole("button", { name: "Asignar" }).click();
  await expect(other.getByRole("alert").filter({ hasText: "Otra persona cambió esta oportunidad" })).toBeVisible();
  await other.reload();
  await expect(other.getByLabel("Responsable")).not.toHaveValue("");
  await expectNoAxeViolations(other);
  await snapshot(other, "opportunity-conflict-1440");
});

test("«Cargar más»: 52 cards in Nueva load as 50 + 2, without duplicates, keeping the filter, at 1440 and 375 px", async ({ page }) => {
  // Synthetic bulk data straight in SQL, owned by ONE so that «Mis oportunidades» shows exactly these cards.
  const [contact] = await sql!`insert into contacts (display_name) values (${`[syn] Volumen ${RUN}`}) returning id`;
  await sql!`insert into opportunities (contact_id, title, owner_user_id, updated_at)
    select ${contact.id}, '[syn] Volumen ' || ${RUN} || ' #' || g, (select id from users where email = ${ONE}), now() - g * interval '1 second'
    from generate_series(1, 52) g`;

  await login(page);
  for (const viewport of [VIEWPORTS[0], VIEWPORTS[2]]) {
    await page.setViewportSize(viewport);
    await page.goto("/app/pipeline?responsable=yo");
    const nueva = column(page, "nueva");
    await expect(page.getByTestId("count-nueva")).toHaveText("Mostrando 50 de 52");
    await expect(page.getByTestId("count-contactada")).toHaveText("Mostrando 0 de 0");
    await expectNoHorizontalScroll(page);
    await snapshot(page, `pipeline-${viewport.name}`);
    await nueva.getByRole("button", { name: "Cargar más" }).click();
    await expect(page.getByTestId("count-nueva")).toHaveText("Mostrando 52 de 52");
    await expect(nueva.getByRole("button", { name: "Cargar más" })).toHaveCount(0);
    const ids = await nueva.locator("[data-opportunity-id]").evaluateAll((els) => els.map((e) => e.getAttribute("data-opportunity-id")));
    expect(ids).toHaveLength(52);
    expect(new Set(ids).size).toBe(52);
    await expect(page.locator(":focus")).toHaveText(/#\d+/);
    await expectNoHorizontalScroll(page);
    if (viewport.name === "1440") await expectNoAxeViolations(page);
  }

  // Moving a card loaded on the second page: it becomes the first of Contactada and the filter is kept.
  const nueva = column(page, "nueva");
  const target = nueva.locator("[data-opportunity-id]").nth(51);
  const title = (await target.getByRole("link").textContent())!.trim();
  await target.getByLabel(`Etapa de ${title}`).selectOption("contactada");
  await Promise.all([page.waitForURL(/\/app\/pipeline\?responsable=yo$/), target.getByRole("button", { name: "Mover" }).click()]);
  await expect(column(page, "contactada").locator("li").first()).toContainText(title);
  await expect(page.getByTestId("count-nueva")).toHaveText("Mostrando 50 de 51");
  await expect(page.getByTestId("count-contactada")).toHaveText("Mostrando 1 de 1");
});

test("responsive: contacts, forms and pipeline without horizontal scroll at 1440, 1024 and 375 px", async ({ page }) => {
  await login(page);
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    for (const path of ["/app/contactos", "/app/contactos/nuevo", contactUrl, opportunityUrl, "/app/pipeline"]) {
      await page.goto(path);
      await expectNoHorizontalScroll(page);
    }
    await page.goto("/app/contactos");
    await snapshot(page, `contacts-list-${viewport.name}`);
    await page.goto("/app/pipeline");
    await snapshot(page, `pipeline-all-${viewport.name}`);
  }
  await page.setViewportSize(VIEWPORTS[2]);
  await page.goto(contactUrl);
  await expectNoAxeViolations(page);
  await snapshot(page, "contact-detail-375");
});
