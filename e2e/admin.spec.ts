// Sprint 012: administration against the Docker app with real Supabase Auth sessions (crm phase). The synthetic admin
// (one) adds an allowlist entry, rejects a duplicate, deactivates the synthetic user (two) — whose next request goes to
// /login even with their live session — and reactivates them. The user sees no Administración link and gets a 403 on
// the admin pages. The admin cannot deactivate their own account. Also the events view, axe and the three widths.
import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations, expectNoHorizontalScroll, snapshot, VIEWPORTS } from "./a11y";

const RUN = process.env.E2E_RUN_ID ?? "local";
const ONE = `one.${RUN}@example.test`;
const TWO = `two.${RUN}@example.test`;
const PW_ONE = "Owner-chosen-password-1-new";
const PW_TWO = "Owner-two-password-123";

test.skip(process.env.E2E_PHASE !== "crm", "runs inside scripts/auth-e2e.sh (crm phase)");
test.describe.configure({ mode: "serial" });

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await Promise.all([page.waitForURL(/\/app$/), page.getByRole("button", { name: "Entrar" }).click()]);
}

const userRow = (page: Page, email: string) => page.locator(`tr[data-user-email="${email}"]`);

test("a `user` has no Administración link and gets 403 on the admin pages", async ({ page }) => {
  await login(page, TWO, PW_TWO);
  await expect(page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Administración" })).toHaveCount(0);
  for (const path of ["/app/admin/usuarios", "/app/admin/eventos"]) {
    const res = await page.goto(path);
    expect(res?.status()).toBe(403);
    await expect(page.getByRole("heading", { name: "Sin permiso" })).toBeVisible();
    await expect(page.getByText(ONE)).toHaveCount(0);
    // Sprint 014, T10: the skeleton streams only after requireAdmin(), so not even the placeholder reaches a `user`.
    expect(await res!.text()).not.toContain("data-skeleton");
  }
});

test("without a session the admin pages redirect to /login", async ({ page }) => {
  await page.goto("/app/admin/usuarios");
  await expect(page).toHaveURL(/\/login$/);
});

test("admin adds an entry, a duplicate is rejected, and their own account has no deactivate button", async ({ page }) => {
  const added = `added.${RUN}@example.test`;
  await login(page, ONE, PW_ONE);
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Administración" }).click();
  await expect(page).toHaveURL(/\/app\/admin\/usuarios$/);
  await expect(userRow(page, ONE).getByText("Tu cuenta")).toBeVisible();
  await expect(userRow(page, ONE).getByRole("button")).toHaveCount(0);

  await page.getByLabel("Correo").fill(added.toUpperCase());
  await page.getByLabel("Rol").selectOption("user");
  await page.getByRole("button", { name: "Agregar" }).click();
  await expect(page.getByRole("status")).toContainText(`Se agregó ${added}`);
  await expect(userRow(page, added)).toContainText("Pendiente de registro");
  await expect(userRow(page, added)).toHaveAttribute("data-active", "true");

  await page.getByLabel("Correo").fill(added);
  await page.getByRole("button", { name: "Agregar" }).click();
  await expect(page.getByText("Ese correo ya está en la lista de usuarios.")).toBeVisible();
  await expect(page.locator(`tr[data-user-email="${added}"]`)).toHaveCount(1);
});

test("deactivation applies on the user's next request; reactivation restores access", async ({ page, browser }) => {
  const userContext = await browser.newContext();
  const userPage = await userContext.newPage();
  await login(userPage, TWO, PW_TWO);

  await login(page, ONE, PW_ONE);
  await page.goto("/app/admin/usuarios");
  await userRow(page, TWO).getByRole("button", { name: `Desactivar ${TWO}` }).click();
  await expect(page.getByRole("status")).toContainText("Usuario desactivado");
  await expect(userRow(page, TWO)).toHaveAttribute("data-active", "false");

  await userPage.goto("/app");
  await expect(userPage).toHaveURL(/\/login$/);

  await userRow(page, TWO).getByRole("button", { name: `Activar ${TWO}` }).click();
  await expect(page.getByRole("status")).toContainText("Usuario activado");
  // The Supabase session was never revoked: reactivation alone lets the same session in again.
  await userPage.goto("/app");
  await expect(userPage.getByTestId("current-user")).toBeVisible();
  await userContext.close();
});

test("events view: read-only sections, responsive and accessible at 1440, 1024 and 375 px", async ({ page }) => {
  await login(page, ONE, PW_ONE);
  await page.goto("/app/admin/eventos");
  await expect(page.getByRole("heading", { name: "Pendientes de revisión" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Entregas rechazadas o fallidas" })).toBeVisible();
  // Read-only: nothing in the page body resolves, closes or reprocesses an event.
  await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
  for (const path of ["/app/admin/eventos", "/app/admin/usuarios"]) {
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport);
      await page.goto(path);
      await expectNoHorizontalScroll(page);
    }
    await expectNoAxeViolations(page);
  }
  await snapshot(page, "admin-usuarios-375");
});
