// Sprint 009: the conversion as the user sees it — the attributed purchase in the opportunity, the signup and sales in
// the contact and «Ganadas recientes» under the pipeline — against the Docker app with a real Supabase Auth session.
// Runs in the `crm` phase of scripts/auth-e2e.sh. Fixtures are inserted as crm_poc_app through E2E_APP_DB_URL
// (D-004-12). Synthetic data only.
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

let tag = "";
let contactUrl = "";
let opportunityUrl = "";
let title = "";

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(ONE);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await Promise.all([page.waitForURL(/\/app$/), page.getByRole("button", { name: "Entrar" }).click()]);
}

test.beforeAll(async ({}, info) => {
  tag = `${RUN}.${info.retry}`;
  title = `[syn] Plan con compra ${tag}`;
  const [c] = await sql!`insert into contacts (display_name, external_account_id, signed_up_at)
    values (${`[syn] Cliente comprador ${tag}`}, ${`syn-${tag}-cuenta`}, now() - interval '3 days') returning id`;
  const [o] = await sql!`insert into opportunities (contact_id, title, stage, created_at, won_at)
    values (${c.id}, ${title}, 'ganada', now() - interval '2 days', now() - interval '1 day') returning id`;
  const [won] = await sql!`insert into sales (contact_id, external_sale_id, status, amount, currency, occurred_at)
    values (${c.id}, ${`syn-${tag}-v1`}, 'confirmed', '1500.50', 'MXN', now() - interval '1 day') returning id`;
  await sql!`insert into attributions (sale_id, opportunity_id) values (${won.id}, ${o.id})`;
  await sql!`insert into sales (contact_id, external_sale_id, status, amount, currency, occurred_at)
    values (${c.id}, ${`syn-${tag}-v2`}, 'confirmed', '200.00', 'MXN', now() - interval '1 hour')`;
  contactUrl = `/app/contactos/${c.id}`;
  opportunityUrl = `/app/oportunidades/${o.id}`;
});

test("the ganada opportunity shows its attributed purchase", async ({ page }) => {
  await login(page);
  await page.goto(opportunityUrl);
  const section = page.getByRole("region", { name: "Compra atribuida" });
  await expect(section).toBeVisible();
  await expect(section.getByTestId("purchase-amount")).toContainText("1,500.50");
  await expect(section).toContainText(`syn-${tag}-v1`);
});

test("the contact lists its signup and both sales, one without attribution", async ({ page }) => {
  await login(page);
  await page.goto(contactUrl);
  const section = page.getByRole("region", { name: "Alta y compras" });
  await expect(section).toContainText(`syn-${tag}-cuenta`);
  await expect(section.getByTestId("signed-up")).not.toContainText("Sin alta");
  await expect(section.locator(`[data-sale-id="syn-${tag}-v1"]`).getByRole("link", { name: title })).toBeVisible();
  await expect(section.locator(`[data-sale-id="syn-${tag}-v2"]`)).toContainText("Sin atribución");
});

test("the pipeline lists it under «Ganadas recientes»", async ({ page }) => {
  await login(page);
  await page.goto("/app/pipeline");
  const section = page.getByRole("region", { name: "Ganadas recientes" });
  await expect(section.getByRole("link", { name: title })).toBeVisible();
});

test("responsive and accessible at 1440, 1024 and 375 px", async ({ page }) => {
  await login(page);
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    for (const url of [opportunityUrl, contactUrl, "/app/pipeline"]) {
      await page.goto(url);
      await expectNoHorizontalScroll(page);
    }
  }
  for (const url of [opportunityUrl, contactUrl, "/app/pipeline"]) {
    await page.goto(url);
    await expectNoAxeViolations(page);
  }
  await snapshot(page, "conversion-pipeline-375");
});
