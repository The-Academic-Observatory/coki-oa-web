import { expect, test } from "@playwright/test";

test("Should navigate to Country: Indonesia", async ({ page }) => {
  const route = "/";
  await page.goto(route);
  await expect(page).toHaveURL(route);

  // Click Indonesia
  await page.locator("tr[data-test='IDN'] > td:first-of-type > a").click();

  await expect(page).toHaveURL("/country/IDN/");
  await expect(page.locator("h1")).toContainText("Indonesia");
});

test("Should navigate to the first Institution in the table", async ({ page }) => {
  const route = "/";
  await page.goto(route);
  await expect(page).toHaveURL(route);

  // Click Institution tab
  await page.locator("button[data-test='tab-institution']").click();

  // Click the first real institution row (skeleton rows have no link)
  const row = page.locator("tr[data-test]:has(td:first-of-type > a[href^='/institution/'])").first();
  const id = await row.getAttribute("data-test");
  await row.locator("td:first-of-type > a").click();

  await expect(page).toHaveURL(`/institution/${id}/`);
  await expect(page.locator("h1")).toBeVisible();
});
