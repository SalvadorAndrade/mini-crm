// Shared checks for the Sprint 002 UI: axe (WCAG 2.x A/AA, D-002-3), horizontal overflow and optional screenshots.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export const VIEWPORTS = [
  { name: "1440", width: 1440, height: 900 },
  { name: "1024", width: 1024, height: 768 },
  { name: "375", width: 375, height: 812 },
] as const;

/**
 * Sprint 014, T10: pages stream their data inside <Suspense>, so navigation can resolve while a skeleton is still on
 * screen. Every check below waits until no placeholder is left, so it audits the real content, never the skeleton.
 */
export async function settled(page: Page) {
  await expect(page.locator("[data-skeleton]")).toHaveCount(0, { timeout: 15_000 });
}

export async function expectNoAxeViolations(page: Page) {
  await settled(page);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

export async function expectNoHorizontalScroll(page: Page) {
  await settled(page);
  const { scroll, client, culprits } = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    // The innermost elements that stick out on the right, to say what overflows instead of only that it does.
    const out = [...document.body.querySelectorAll<HTMLElement>("*")].filter(
      (el) => el.getBoundingClientRect().right > width + 0.5 && ![...el.children].some((c) => c.getBoundingClientRect().right > width + 0.5),
    );
    const describe = (el: HTMLElement) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}.${[...el.classList].slice(0, 4).join(".")} (${Math.round(el.getBoundingClientRect().right)}px)`;
    return { scroll: document.documentElement.scrollWidth, client: width, culprits: out.slice(0, 3).map(describe) };
  });
  expect(scroll, `horizontal overflow on ${new URL(page.url()).pathname}: ${culprits.join(", ")}`).toBeLessThanOrEqual(client);
}

/** Evidence screenshots only when E2E_SCREENSHOT_DIR is set (never in CI); synthetic accounts only. */
export async function snapshot(page: Page, name: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (!dir) return;
  await settled(page);
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}
