// Sprint 014, Tarea 4: «Compras por validar» as the admin uses it — a sale without date confirmed with captured date and
// evidence (the earlier opportunity is won), a rejection that requires its reason, the resolutions table, a `user`
// stopped with 403, axe and the three widths. Runs in the `crm` phase of scripts/auth-e2e.sh; fixtures are inserted as
// crm_poc_app through E2E_APP_DB_URL (D-004-12). Synthetic data only.
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { expectNoAxeViolations, expectNoHorizontalScroll, snapshot, VIEWPORTS } from "./a11y";

const RUN = process.env.E2E_RUN_ID ?? "local";
const ONE = `one.${RUN}@example.test`;
const TWO = `two.${RUN}@example.test`;
const PW_ONE = "Owner-chosen-password-1-new";
const PW_TWO = "Owner-two-password-123";
const APP_DB = process.env.E2E_APP_DB_URL;

test.skip(process.env.E2E_PHASE !== "crm", "runs inside scripts/auth-e2e.sh (crm phase)");
test.describe.configure({ mode: "serial" });

const sql = APP_DB ? postgres(APP_DB, { max: 1, onnotice: () => {} }) : undefined;
test.afterAll(async () => sql?.end());

let tag = "";
let buyer = "";
let opportunityUrl = "";

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await Promise.all([page.waitForURL(/\/app$/), page.getByRole("button", { name: "Entrar" }).click()]);
}

const card = (page: Page, sale: string) => page.locator(`li[data-sale-id="${sale}"]`);

test.beforeAll(async ({}, info) => {
  tag = `${RUN}.${info.retry}`;
  buyer = `[syn] Comprador por validar ${tag}`;
  const [c] = await sql!`insert into contacts (display_name, external_account_id) values (${buyer}, ${`syn-${tag}-revision`}) returning id`;
  const [o] = await sql!`insert into opportunities (contact_id, title, created_at)
    values (${c.id}, ${`[syn] Plan por validar ${tag}`}, now() - interval '10 days') returning id`;
  await sql!`insert into sales (contact_id, external_sale_id, status, amount, currency, category, received_at)
    values (${c.id}, ${`syn-${tag}-sin-fecha`}, 'pending_review', '1500.00', 'MXN', 'Credits', now() - interval '2 hours')`;
  await sql!`insert into sales (contact_id, external_sale_id, status, amount, currency, occurred_at, category, received_at)
    values (${c.id}, ${`syn-${tag}-sospechosa`}, 'pending_review', '300.00', 'MXN', now() - interval '1 day', 'Suscriptions', now() - interval '1 hour')`;
  opportunityUrl = `/app/oportunidades/${o.id}`;
});

test("a `user` gets 403 on Compras por validar", async ({ page }) => {
  await login(page, TWO, PW_TWO);
  const res = await page.goto("/app/admin/compras");
  expect(res?.status()).toBe(403);
  await expect(page.getByText(buyer)).toHaveCount(0);
});

test("admin confirms a sale without date by capturing it with evidence; the earlier opportunity is won", async ({ page }) => {
  await login(page, ONE, PW_ONE);
  await page.goto("/app/admin/usuarios");
  await page.getByRole("link", { name: "Compras por validar" }).click();
  await expect(page).toHaveURL(/\/app\/admin\/compras$/);
  const pending = card(page, `syn-${tag}-sin-fecha`);
  await expect(pending).toContainText("Compra sin fecha efectiva");
  await expect(pending).toContainText("Credits");

  await pending.getByRole("button", { name: "Confirmar…" }).click();
  await pending.getByRole("button", { name: "Confirmar compra" }).click(); // without the missing date
  await expect(pending.getByText("Captura una fecha válida que no esté en el futuro.")).toBeVisible();

  const yesterday = new Date(Date.now() - 24 * 3600 * 1000);
  const local = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Mexico_City", dateStyle: "short", timeStyle: "short" }).format(yesterday).replace(" ", "T");
  await pending.getByLabel("Fecha efectiva de compra").fill(local);
  await pending.getByLabel("Evidencia").fill("[syn] Comprobante de pago");
  await pending.getByRole("button", { name: "Confirmar compra" }).click();
  await expect(page.getByRole("status").filter({ hasText: "la oportunidad pasó a Ganada" })).toBeVisible();
  await expect(card(page, `syn-${tag}-sin-fecha`)).toHaveCount(0);
  await expect(page.getByTestId("resolved-table")).toContainText("[syn] Comprobante de pago");

  await page.goto(opportunityUrl);
  await expect(page.getByText("Ganada").first()).toBeVisible();
});

test("rejecting requires a reason; the rejection is listed with its reason", async ({ page }) => {
  await login(page, ONE, PW_ONE);
  await page.goto("/app/admin/compras");
  const pending = card(page, `syn-${tag}-sospechosa`);
  await pending.getByRole("button", { name: "Rechazar…" }).click();
  await pending.getByRole("button", { name: "Rechazar compra" }).click();
  await expect(pending.getByText("Escribe el motivo del rechazo (hasta 1000 caracteres).")).toBeVisible();
  await pending.getByLabel("Motivo del rechazo").fill("[syn] Pago no reconocido");
  await pending.getByRole("button", { name: "Rechazar compra" }).click();
  await expect(page.getByRole("status").filter({ hasText: "compra rechazada" })).toBeVisible();
  await expect(card(page, `syn-${tag}-sospechosa`)).toHaveCount(0);
  await expect(page.getByTestId("resolved-table")).toContainText("[syn] Pago no reconocido");
});

test("responsive and accessible at 1440, 1024 and 375 px", async ({ page }) => {
  await login(page, ONE, PW_ONE);
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    await page.goto("/app/admin/compras");
    await expectNoHorizontalScroll(page);
  }
  await expectNoAxeViolations(page);
  await snapshot(page, "admin-compras-375");
});
