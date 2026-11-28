// Sprint 004: follow-ups against the Docker app, the local Supabase stack and crm_poc_app with RLS, with a real Supabase
// Auth session (user ONE of the `main` phase). Runs in the `crm` phase of scripts/auth-e2e.sh after crm.spec.ts.
// Fixtures with past dates are inserted as crm_poc_app through E2E_APP_DB_URL, never as an administrator (D-004-12).
// Synthetic data only.
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { expectNoAxeViolations, expectNoHorizontalScroll, snapshot, VIEWPORTS } from "./a11y";

const RUN = process.env.E2E_RUN_ID ?? "local";
const ONE = `one.${RUN}@example.test`;
const PASSWORD = "Owner-chosen-password-1-new";
const APP_DB = process.env.E2E_APP_DB_URL;

test.skip(process.env.E2E_PHASE !== "crm", "runs inside scripts/auth-e2e.sh (crm phase)");
test.describe.configure({ mode: "serial" });

const sql = APP_DB ? postgres(APP_DB, { max: 1, onnotice: () => {} }) : undefined;
test.afterAll(async () => sql?.end());

let TRY = 0;
let contactId = "";
let opportunityUrl = "";
const title = () => `[syn] Seguimiento ${RUN}.${TRY}`;
const stale = () => `[syn] Vencida y abandonada ${RUN}.${TRY}`;

/** "YYYY-MM-DDTHH:MM" in Mexico City, `days` from now (the value a person types in datetime-local). */
function localInput(days: number): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: "America/Mexico_City", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(new Date(Date.now() + days * 86_400_000))
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(ONE);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await Promise.all([page.waitForURL(/\/app$/), page.getByRole("button", { name: "Entrar" }).click()]);
}

const history = (page: Page) => page.locator("section", { has: page.getByRole("heading", { name: "Historial" }) });
const listRow = (page: Page, text: string) => page.locator("tr[data-opportunity-id]", { hasText: text });
const card = (page: Page, text: string) => page.locator("li[data-opportunity-id]", { hasText: text });
/** The crm phase leaves more than 50 opportunities of user ONE; this spec's opportunities are unassigned, so the lists
 * are read with «Sin asignar» to keep them on the first page. */
async function tab(page: Page, view: string) {
  await page.goto(`/app/seguimientos?vista=${view}&responsable=sin`);
}

test.beforeAll(async ({}, info) => {
  TRY = info.retry;
  const [c] = await sql!`insert into contacts (display_name) values (${`[syn] Cliente seguimiento ${RUN}.${TRY}`}) returning id`;
  contactId = c.id;
});

test("a new opportunity has no next date: card and «Sin programar»", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.goto(`/app/oportunidades/nueva?contacto=${contactId}`);
  await page.getByLabel("Título").fill(title());
  await Promise.all([page.waitForURL(/\/app\/oportunidades\/[0-9a-f-]{36}$/), page.getByRole("button", { name: "Crear oportunidad" }).click()]);
  opportunityUrl = page.url();
  await expect(page.getByTestId("next-contact")).toContainText("Sin próxima fecha");
  await expect(page.getByTestId("last-followup")).toHaveText("Sin seguimientos todavía");

  await page.goto("/app/pipeline");
  await expect(card(page, title()).getByTestId("card-next")).toHaveText("Sin próxima fecha");
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Seguimientos" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Seguimientos" })).toBeVisible();
  await expect(page.getByLabel("Responsable")).toHaveValue(""); // «Todos» by default (D-004-7)
  await page.getByRole("link", { name: /^Sin programar/ }).click();
  await expect(page.getByRole("link", { name: /^Sin programar/ })).toHaveAttribute("aria-current", "page");
  await page.getByLabel("Responsable").selectOption("sin");
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page).toHaveURL(/vista=sin-programar&responsable=sin/);
  await expect(listRow(page, title()).locator('[data-followup="sin-fecha"]')).toBeVisible();
});

test("registering a call with a future date: one history entry, last follow-up and «Pendientes» (S004-AC-01, AC-02)", async ({ page }) => {
  await login(page);
  await page.goto(opportunityUrl);
  await page.getByLabel("Tipo").selectOption("llamada");
  await page.getByLabel("Descripción").fill("[syn] Acordamos enviar propuesta");
  await page.getByLabel("Próxima fecha (opcional)").fill(localInput(2));
  await page.getByRole("button", { name: "Registrar" }).click();
  await expect(history(page).locator('[data-activity-kind="manual"]')).toHaveCount(1);
  await expect(history(page)).toContainText("registró una llamada y fijó la próxima fecha a");
  await expect(history(page)).toContainText("[syn] Acordamos enviar propuesta");
  await expect(page.getByTestId("last-followup")).not.toHaveText("Sin seguimientos todavía");
  await expect(page.getByTestId("next-contact").locator('[data-followup="pendiente"]')).toBeVisible();
  await expectNoAxeViolations(page);
  await snapshot(page, "followup-detail-1440");

  await tab(page, "pendientes");
  await expect(listRow(page, title()).locator('[data-followup="pendiente"]')).toBeVisible();
});

test("a past next date is rejected next to the field and nothing changes (AC-FUP-02)", async ({ page }) => {
  await login(page);
  await page.goto(opportunityUrl);
  const field = page.getByLabel("Próxima fecha", { exact: true });
  const before = await field.inputValue();
  await field.fill(localInput(-1));
  await page.getByRole("button", { name: "Guardar fecha" }).click();
  await expect(page.getByText("Elige una fecha y hora futuras.")).toBeVisible();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await page.reload();
  await expect(page.getByLabel("Próxima fecha", { exact: true })).toHaveValue(before);
});

test("date presets: «En 5 días» fills the same field with today + 5 in Mexico City, keeps the time and is saved (Sprint 014, T6)", async ({ page }) => {
  await login(page);
  await page.goto(opportunityUrl);
  const field = page.getByLabel("Próxima fecha", { exact: true });
  const time = (await field.inputValue()).slice(11, 16) || "10:00";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());
  const [y, m, d] = today.split("-").map(Number);
  const expected = `${new Date(Date.UTC(y, m - 1, d + 5)).toISOString().slice(0, 10)}T${time}`;
  const presets = page.locator("form", { has: field }).getByRole("group", { name: "Accesos rápidos" });
  await presets.getByRole("button", { name: "En 5 días" }).click();
  await expect(field).toHaveValue(expected);
  await expect(presets.getByRole("button", { name: "En 5 días" })).toHaveAttribute("aria-pressed", "true");
  await expect(presets.getByRole("button", { name: "En 3 días" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("next-contact-selected")).toContainText("Fecha seleccionada:");
  await expectNoAxeViolations(page);
  await Promise.all([page.waitForResponse((r) => r.request().method() === "POST"), page.getByRole("button", { name: "Guardar fecha" }).click()]);
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(page.getByLabel("Próxima fecha", { exact: true })).toHaveValue(expected);
  // Typing by hand releases the preset: the calendar keeps working as before.
  await page.getByLabel("Próxima fecha", { exact: true }).fill(localInput(2));
  await expect(page.locator("form", { has: field }).getByRole("group", { name: "Accesos rápidos" }).getByRole("button", { name: "En 5 días" })).toHaveAttribute("aria-pressed", "false");
});

test("vencida and abandonada with the real clock: lists, badges and card (S004-AC-03, AC-04)", async ({ page }) => {
  await sql!`insert into opportunities (contact_id, title, next_contact_at, created_at)
    values (${contactId}, ${stale()}, now() - interval '1 minute', now() - interval '15 days')`;
  await login(page);
  await tab(page, "vencidas");
  const row = listRow(page, stale());
  await expect(row.locator('[data-followup="vencida"]')).toBeVisible();
  await expect(row.locator('[data-followup="abandonada"]')).toBeVisible();
  await expect(page.getByText("Una oportunidad puede aparecer en más de una lista.")).toBeVisible();
  await expectNoAxeViolations(page);
  await snapshot(page, "followups-vencidas-1440");
  await tab(page, "abandonadas");
  await expect(listRow(page, stale())).toBeVisible();
  await tab(page, "pendientes");
  await expect(listRow(page, stale())).toHaveCount(0);
  await page.goto("/app/pipeline");
  const c = card(page, stale());
  await expect(c.locator('[data-followup="vencida"]')).toBeVisible();
  await expect(c.locator('[data-followup="abandonada"]')).toBeVisible();
});

test("closing as perdida needs a reason and removes it from the pipeline and every list; reopening needs a note (S004-AC-05)", async ({ page }) => {
  await login(page);
  await page.goto(opportunityUrl);
  await page.getByText("Cerrar como perdida", { exact: true }).first().click(); // <summary>
  await page.getByRole("button", { name: "Cerrar como perdida" }).click();
  await expect(page.getByText("Escribe el motivo.")).toBeVisible();
  await page.getByLabel("Motivo").fill("[syn] Eligió otro proveedor");
  await page.getByRole("button", { name: "Cerrar como perdida" }).click();
  await expect(page.getByText("Cerrada como perdida el")).toBeVisible();
  await expect(page.getByRole("button", { name: "Registrar" })).toHaveCount(0);
  await expect(history(page)).toContainText("cerró la oportunidad como perdida");
  await expect(history(page)).toContainText("Motivo: [syn] Eligió otro proveedor");
  await snapshot(page, "followup-lost-1440");

  await page.goto("/app/pipeline");
  await expect(card(page, title())).toHaveCount(0);
  for (const view of ["vencidas", "abandonadas", "pendientes", "sin-programar"]) {
    await tab(page, view);
    await expect(listRow(page, title())).toHaveCount(0);
  }

  await page.goto(opportunityUrl);
  await page.getByRole("button", { name: "Reabrir" }).click();
  await expect(page.getByText("Escribe la nota de reapertura.")).toBeVisible();
  await page.getByLabel("Nota de reapertura").fill("[syn] Vuelve a pedir cotización");
  await page.getByRole("button", { name: "Reabrir" }).click();
  await expect(history(page)).toContainText("reabrió la oportunidad en Contactada");
  await expect(history(page)).toContainText("Nota: [syn] Vuelve a pedir cotización");
  await expect(page.getByTestId("next-contact")).toContainText("Sin próxima fecha");
  await tab(page, "sin-programar");
  await expect(listRow(page, title())).toBeVisible();
});

test("conflict: two tabs register on the same version; the second sees the conflict and keeps its text (S004-AC-07)", async ({ page, context }) => {
  await login(page);
  const other = await context.newPage();
  await page.goto(opportunityUrl);
  await other.goto(opportunityUrl);
  await page.getByLabel("Descripción").fill("[syn] Primera nota");
  await page.getByRole("button", { name: "Registrar" }).click();
  await expect(history(page)).toContainText("[syn] Primera nota");
  await other.getByLabel("Tipo").selectOption("nota");
  await other.getByLabel("Descripción").fill("[syn] Nota que no debe perderse");
  await other.getByRole("button", { name: "Registrar" }).click();
  await expect(other.getByRole("alert").filter({ hasText: "Otra persona cambió esta oportunidad" })).toBeVisible();
  await expect(other.getByLabel("Descripción")).toHaveValue("[syn] Nota que no debe perderse");
  await expectNoAxeViolations(other);
  await snapshot(other, "followup-conflict-1440");
  await other.reload();
  await expect(history(other)).not.toContainText("[syn] Nota que no debe perderse");
});

test("persistence: after logging out and back in the follow-ups, closing and reopening are still there", async ({ page }) => {
  await login(page);
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await page.waitForURL(/\/login$/);
  await login(page);
  await page.goto(opportunityUrl);
  await expect(history(page).locator('[data-activity-kind="manual"]')).toHaveCount(2);
  for (const type of ["closed_lost", "reopened"]) await expect(history(page).locator(`[data-activity-type="${type}"]`)).toHaveCount(1);
});

test("responsive and accessible: Seguimientos and the detail at 1440, 1024 and 375 px", async ({ page }) => {
  await login(page);
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    for (const path of ["/app/seguimientos", "/app/seguimientos?vista=abandonadas", "/app/seguimientos?vista=pendientes", "/app/seguimientos?vista=sin-programar", opportunityUrl, "/app/pipeline"]) {
      await page.goto(path);
      await expectNoHorizontalScroll(page);
    }
    await page.goto("/app/seguimientos");
    await snapshot(page, `followups-${viewport.name}`);
  }
  await page.setViewportSize(VIEWPORTS[2]);
  await page.goto("/app/seguimientos");
  await expectNoAxeViolations(page);
  await page.goto(opportunityUrl);
  await expectNoAxeViolations(page);
  await snapshot(page, "followup-detail-375");
});
