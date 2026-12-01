import { expect, Page, test } from "@playwright/test";

test("Country tab region filter: Africa", async ({ page, isMobile }) => {
  await testRegionFilter("country", "Africa", [{ id: "STP", name: "São Tomé and Príncipe" }], page, isMobile);
});

test("Country tab region filter: Americas", async ({ page, isMobile }) => {
  await testRegionFilter("country", "Americas", [{ id: "NIC", name: "Nicaragua" }], page, isMobile);
});

test("Country tab region filter: Asia", async ({ page, isMobile }) => {
  await testRegionFilter("country", "Asia", [{ id: "IDN", name: "Indonesia" }], page, isMobile);
});
test("Country tab region filter: Europe", async ({ page, isMobile }) => {
  await testRegionFilter("country", "Europe", [{ id: "XKX", name: "Kosovo" }], page, isMobile);
});

test("Country tab region filter: Oceania", async ({ page, isMobile }) => {
  await testRegionFilter("country", "Oceania", [{ id: "PYF", name: "French Polynesia" }], page, isMobile);
});
for (const region of ["Africa", "Americas", "Asia", "Europe", "Oceania"]) {
  test(`Institution tab region filter: ${region}`, async ({ page, isMobile }) => {
    await testInstitutionRegionFilter(region, page, isMobile);
  });
}

test("Country tab select countries filter", async ({ page, isMobile }) => {
  await testSelectEntitiesFilter(
    "country",
    "select-countries-accordion-item",
    "select-countries-autocomplete",
    ["Australia", "New Zealand", "United States"],
    [
      { id: "AUS", name: "Australia" },
      { id: "NZL", name: "New Zealand" },
      { id: "USA", name: "United States" },
    ],
    page,
    isMobile,
  );
});

test("Institution tab select institutions filter", async ({ page, isMobile }) => {
  await testSelectEntitiesFilter(
    "institution",
    "select-institutions-accordion-item",
    "select-institutions-autocomplete",
    ["Massachusetts Institute of Technology", "Curtin University", "Harvard University"],
    [
      {
        id: "042nb2s44",
        name: "Massachusetts Institute of Technology",
      },
      { id: "02n415q13", name: "Curtin University" },
      { id: "03vek6s52", name: "Harvard University" },
    ],
    page,
    isMobile,
  );
});

test("Institution tab country filter", async ({ page, isMobile }) => {
  await testSelectEntitiesFilter(
    "institution",
    "institution-country-filter-accordion-item",
    "institution-country-filter-autocomplete",
    ["New Zealand", "Papua New Guinea"],
    [], // No hard-coded institutions: which ones are on the first page depends on the data
    page,
    isMobile,
    {
      param: "countries",
      check: (items) => {
        for (const item of items) {
          expect(["NZL", "PNG"]).toContain(item.country_code);
        }
      },
    },
  );
});

function getPlatform(isMobile: boolean) {
  let platform = "desktop";
  if (isMobile) {
    platform = "mobile";
  }
  return platform;
}

async function openFiltersForm(platform: string, entityType: string, page: Page, isMobile: boolean) {
  await page.goto("/");

  // Click country or institution tab
  await page.locator(`button[data-test='tab-${entityType}']`).click();

  // Check that list contains expected item
  if (entityType == "country") {
    await expect(page.locator("tr[data-test='IDN']", { hasText: "Indonesia" })).toContainText("Indonesia");
  } else if (entityType == "institution") {
    // Wait for real institution rows (they contain a link, unlike the loading skeleton rows)
    await expect(page.locator("tr[data-test] > td:first-of-type > a[href^='/institution/']").first()).toBeVisible();
  }

  // Click the filtering button for mobile.
  if (isMobile) {
    await page.locator("button[data-test='tab-filter-button']").click();
  }

  // Get form
  return page.locator(`form[data-test='${platform}-${entityType}-form']`);
}

async function testRegionFilter(
  entityType: string,
  region: string,
  expectedEntities: Array<{
    id: string;
    name: string;
  }>,
  page: Page,
  isMobile: boolean,
) {
  const platform = getPlatform(isMobile);
  const form = await openFiltersForm(platform, entityType, page, isMobile);

  // Mark checkbox as true
  // Have to click on label, which is the parent of the checkbox, rather than input
  await form.locator(`label[data-test='region.${region}.value'][type='checkbox']`).click();

  // Test that value is true
  expect(await form.locator(`input[type='checkbox'][id='region.${region}.value']`).isChecked()).toBeTruthy();

  // Locate the "Apply" button
  await form.locator(`button`, { hasText: "Apply" }).click();

  // Assert that expected entities are in our list
  for (const { id, name } of expectedEntities) {
    await expect(page.locator(`tr[data-test='${id}']`)).toContainText(name);
  }
}

async function testInstitutionRegionFilter(region: string, page: Page, isMobile: boolean) {
  const platform = getPlatform(isMobile);
  const form = await openFiltersForm(platform, "institution", page, isMobile);

  // Mark checkbox as true
  await form.locator(`label[data-test='region.${region}.value'][type='checkbox']`).click();
  expect(await form.locator(`input[type='checkbox'][id='region.${region}.value']`).isChecked()).toBeTruthy();

  // Start listening for the filtered API response before clicking Apply.
  // The dashboard sends the region's subregions (not "regions") to the API.
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/institutions?") && response.url().includes("subregions=") && response.status() === 200,
    { timeout: 30_000 },
  );
  await form.locator(`button`, { hasText: "Apply" }).click();
  const result = await (await responsePromise).json();

  // The API returned institutions, all from the selected region
  expect(result.items.length).toBeGreaterThan(0);
  for (const item of result.items) {
    expect(item.region).toBe(region);
  }

  // The table shows the first institution the API returned
  const first = result.items[0];
  await expect(page.locator(`tr[data-test='${first.id}']`)).toContainText(first.name);
}

interface ApiCheck {
  // Query parameter the dashboard sends to the API for this filter
  param: string;
  // Assertions on the institutions the API returned
  check: (items: Array<any>) => void;
}

async function testSelectEntitiesFilter(
  entityType: string,
  accordionItemDataTest: string,
  autocompleteDataTest: string,
  textInputs: Array<string>,
  expectedEntities: Array<{
    id: string;
    name: string;
  }>,
  page: Page,
  isMobile: boolean,
  apiCheck?: ApiCheck,
) {
  const platform = getPlatform(isMobile);
  const form = await openFiltersForm(platform, entityType, page, isMobile);

  // Open accordion item
  const accordionItem = form.locator(`div[data-test='${accordionItemDataTest}']`);
  const autocomplete = form.locator(`div[data-test='${autocompleteDataTest}']`);

  // Open accordion, trying multiple times
  await accordionItem.locator("button").click();
  await autocomplete.waitFor({ state: "visible" });

  // Select entities in autocomplete
  for (const text of textInputs) {
    // Click autocomplete
    await form.locator(`div[data-test='${autocompleteDataTest}'] > div > div > div:nth-of-type(2)`).click();

    // Wait for 1 second
    await page.waitForTimeout(1000);

    // Type text
    await autocomplete.locator("input").fill(text);

    // Wait for 1 second
    await page.waitForTimeout(1000);

    // Find first item in list box
    const firstResult = autocomplete.locator('div[id^="react-select-"][id$="-option-0"]');

    // Click
    await firstResult.click();

    // Wait for 1 second
    await page.waitForTimeout(1000);
  }

  // Start listening for the filtered API response before clicking Apply
  const responsePromise = apiCheck
    ? page.waitForResponse(
        (response) =>
          response.url().includes("/institutions?") &&
          response.url().includes(`${apiCheck.param}=`) &&
          response.status() === 200,
        { timeout: 30_000 },
      )
    : undefined;

  // Locate the "Apply" button
  await form.locator(`button`, { hasText: "Apply" }).click();

  if (apiCheck && responsePromise) {
    const result = await (await responsePromise).json();
    expect(result.items.length).toBeGreaterThan(0);
    apiCheck.check(result.items);

    // The table shows the first institution the API returned
    const first = result.items[0];
    await expect(page.locator(`tr[data-test='${first.id}']`)).toContainText(first.name);
  }

  // Assert that expected entities are in our list
  for (const { id, name } of expectedEntities) {
    await expect(page.locator(`tr[data-test='${id}']`)).toContainText(name);
  }
}
