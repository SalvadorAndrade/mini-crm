import { expect, test } from "@playwright/test";

test("home page loads with neutral content", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Mini CRM/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mini CRM");
  await expect(page.getByText("Acceso restringido al equipo.")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("health endpoint responds", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ status: "ok" });
});
