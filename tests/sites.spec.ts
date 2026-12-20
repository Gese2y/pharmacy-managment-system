import { test } from "./database";
import { expect, type Page } from "@playwright/test";
import { createSite } from "../components/site-content";

const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const input = (p: Page, name: string) => p.getByLabel(name, { exact: true });
const section = (p: Page, value: string) =>
  input(p, "Section").selectOption(value);
const selectSite = (p: Page, value: string) =>
  input(p, "Current pharmacy").selectOption(value);

test("A new pharmacy starts with neutral copy and its own single branch", () => {
  const starter = createSite("Aster", "Bishoftu", "Main", 1, 3);
  expect(JSON.stringify(starter)).not.toMatch(
    /Gelead|Wollo Sefer|Mebrat Hayil|ጊልያድ|መብራት ኃይል|ወሎ ሰፈር/,
  );
  expect(starter.branches).toEqual(["A"]);
  expect(starter.en.headline).toEqual("Aster");
  expect(starter.images.reach).toBe("");
});
test("Create, preview, publish, unpublish and restore a pharmacy independently", async ({
  page,
  context,
}) => {
  await page.goto("/dashboard/2?edit=sites");
  await expect(page.locator(".siteCard")).toHaveCount(3);
  await input(page, "Search pharmacies").fill("tena");
  await expect(page.locator(".siteCard")).toHaveCount(1);
  await button(page, "New pharmacy").click();
  await input(page, "Pharmacy name").fill("Tena Pharmacy");
  await input(page, "City").fill("Bishoftu");
  await input(page, "First branch").fill("Main");
  await button(page, "Create draft").click();
  await expect(page.locator(".formError[role=alert]")).toContainText(
    "already in use",
  );
  await input(page, "Pharmacy name").fill("Merit Pharmacy");
  await expect(input(page, "Site address")).toHaveValue("merit");
  await button(page, "Berry").click();
  await button(page, "Create draft").click();
  await expect(input(page, "Current pharmacy")).toHaveValue("merit");
  const outside = await context.newPage();
  await outside.goto("/pharmacy/merit");
  await expect(outside.locator("h1")).toHaveText("Site unavailable");
  await expect(page.frameLocator("iframe").locator("h1")).toHaveText("Merit");
  await section(page, "appearance");
  await page
    .locator("input[type=file]")
    .setInputFiles("public/images/lookup.webp");
  await expect(page.locator(".cmsLogo")).toBeVisible();
  await section(page, "search");
  await input(page, "Page title").fill("Merit · Bishoftu");
  await section(page, "hero");
  await input(page, "Headline").fill("Our pharmacy");
  await selectSite(page, "gelead");
  await expect(input(page, "Headline")).toHaveValue("Gelead");
  await selectSite(page, "merit");
  await expect(input(page, "Headline")).toHaveValue("Our pharmacy");
  await button(page, "Publish").click();
  await expect(outside.locator("h1")).toHaveText("Our pharmacy");
  await expect(outside.locator(".mast .brand")).toContainText("Merit");
  await expect(outside.locator(".mast .siteLogo")).toBeVisible();
  await expect(outside.locator(".concepts")).toHaveCount(0);
  await expect(outside).toHaveTitle("Merit · Bishoftu");
  await expect(outside.locator("#home")).toHaveCSS("color", "rgb(132, 37, 73)");
  await input(page, "Headline").fill("Merit");
  await button(page, "Publish").click();
  await expect(outside.locator("h1")).toHaveText("Merit");
  await button(page, "Undo publish").click();
  await button(page, "Confirm").click();
  await expect(outside.locator("h1")).toHaveText("Our pharmacy");
  await button(page, "Unpublish").click();
  await button(page, "Confirm").click();
  await expect(outside.locator("h1")).toHaveText("Site unavailable");
  await button(page, "Publish").click();
  await expect(outside.locator("h1")).toHaveText("Our pharmacy");
  await outside.goto("/");
  await expect(outside.locator("h1")).toHaveText("Gelead");
  await outside.goto("/pharmacy/unknown");
  await expect(outside.locator("h1")).toHaveText("Site unavailable");
});
test("Custom services, more than two locations, language and design follow one pharmacy", async ({
  page,
  context,
}) => {
  await page.goto("/dashboard?edit=website&pharmacy=tena");
  await section(page, "branches");
  await expect(input(page, "Branch name")).toHaveCount(1);
  for (const name of ["Central", "South"]) {
    await button(page, "Add branch").click();
    await input(page, "Branch name").last().fill(name);
  }
  await input(page, "Phone").last().fill("invalid");
  await button(page, "Publish").click();
  await expect(page.locator(".formError[role=alert]")).toContainText("phone");
  await input(page, "Phone").last().fill("+251 000 000 000");
  await section(page, "services");
  await button(page, "Add service").click();
  await input(page, "Title").last().fill("Store pickup");
  await input(page, "Description").last().fill("Pick up your order here.");
  await button(page, "አማ").click();
  await input(page, "Title").last().fill("ትዕዛዝ መቀበያ");
  await button(page, "EN").click();
  await expect(input(page, "Title").last()).toHaveValue("Store pickup");
  await section(page, "appearance");
  await input(page, "Default language").selectOption("am");
  await input(page, "Landing design").selectOption("2");
  await button(page, "Publish").click();
  await expect(page.locator(".cmsState")).toHaveText("Published");
  const visitor = await context.newPage();
  await visitor.goto("/pharmacy/tena");
  await expect(visitor.locator("html")).toHaveAttribute("lang", "am");
  await expect(visitor.locator(".destinations button")).toHaveCount(3);
  await visitor.locator(".destinations button").last().click();
  await expect(visitor.locator(".contactNumber")).toHaveAttribute(
    "href",
    "tel:+251000000000",
  );
  await expect(visitor.locator(".mapsGo")).toHaveAttribute("href", /South/);
  await visitor.locator(".language>button").click();
  await visitor.locator('.locales button[lang="en"]').click();
  await visitor.locator(".links").getByText("Services").click();
  await visitor.getByRole("button", { name: "Store pickup" }).click();
  await expect(visitor.locator("dialog")).toContainText(
    "Pick up your order here.",
  );
  await section(page, "branches");
  await button(page, "Remove branch 1").click();
  await input(page, "Landing design").selectOption("3");
  await button(page, "Publish").click();
  await expect(visitor.locator(".photoIntro")).toBeVisible();
  await visitor.locator(".mainVisit").click();
  await expect(visitor.locator(".addresses>div")).toHaveCount(2);
  await expect(visitor.locator(".addresses")).not.toContainText("Bole");
  await visitor.goto("/pharmacy/gelead");
  await expect(visitor.locator("h1")).toHaveText("Gelead");
});
test("Both designs expose site management only to the demo admin and fit on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const dashboard of ["/dashboard", "/dashboard/2"]) {
    await page.goto(dashboard + "?edit=sites");
    await expect(page.locator(".siteCard")).toHaveCount(3);
    for (const lang of ["en", "am"]) {
      if ((await page.locator("html").getAttribute("lang")) !== lang)
        await page.locator(".d-lang").click();
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(360);
    }
    await page.locator(".d-lang").click();
    await page.locator(".siteTools button.primary").click();
    await expect
      .poll(() =>
        page.locator("dialog").evaluate((d) => d.scrollWidth - d.clientWidth),
      )
      .toEqual(0);
    await page.keyboard.press("Escape");
    await page.locator(".who").click();
    await page
      .locator(".roleList")
      .getByText("Pharmacist", { exact: true })
      .click();
    await expect(
      page.locator('.rail nav button[title="Pharmacy sites"]'),
    ).toHaveCount(0);
  }
});
test("Site edits reject stale revisions and backups restore published sites", async ({
  page,
  context,
}) => {
  const url = "/dashboard?edit=website&pharmacy=tena";
  await page.goto(url);
  await expect(input(page, "Headline")).toHaveValue("Tena");
  const tab = await context.newPage();
  await tab.goto(url);
  await expect(input(tab, "Headline")).toHaveValue("Tena");
  await input(page, "Headline").fill("Tena today");
  await button(page, "Publish").click();
  await input(tab, "Headline").fill("Stale headline");
  await button(tab, "Publish").click();
  await expect(tab.locator(".formError[role=alert]")).toContainText(
    "newer version",
  );
  await tab.close();
  const back = () => page.locator('.rail nav button[title="Backups"]').click();
  await back();
  await button(page, "Create backup").click();
  await button(page, "Confirm").click();
  await expect(page.locator(".confirmBox")).toContainText("Backup created");
  await page.goto(url);
  await input(page, "Headline").fill("Tena tomorrow");
  await button(page, "Publish").click();
  await back();
  await button(page, "Restore backup").click();
  await button(page, "Confirm").click();
  await expect(page.locator(".confirmBox")).toContainText("Backup restored");
  await page.goto("/pharmacy/tena");
  await expect(page.locator("h1")).toHaveText("Tena today");
});

test("A website export excludes operational records and imports only as an independent draft", async ({
  page,
}) => {
  await page.goto("/dashboard?edit=website&pharmacy=tena");
  await input(page, "Headline").fill("Tena market");
  await section(page, "appearance");
  await input(page, "Custom color").fill("#005544");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    button(page, "Export site").click(),
  ]);
  const file = await download.path();
  const { readFile } = await import("node:fs/promises");
  const data = JSON.parse(await readFile(file, "utf8"));
  expect(Object.keys(data).sort()).toEqual(["format", "site", "slug"]);
  expect(data.site.color).toBe("#005544");
  expect(data.site.en.headline).toBe("Tena market");
  expect(JSON.stringify(data)).not.toMatch(
    /staff|sales|backup|customers|Gelead/i,
  );
  await page.locator('.rail [title="Pharmacy sites"]').click();
  const upload = input(page, "Website file");
  await upload.setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        ...data,
        site: { ...data.site, logo: "https://example.com/not-an-upload.png" },
      }),
    ),
  });
  await expect(page.locator(".formError")).toContainText("valid website");
  await upload.setInputFiles(file);
  await expect(input(page, "Site address")).toHaveValue("tena");
  await button(page, "Create draft").click();
  await expect(page.locator("dialog .formError")).toContainText(
    "different site address",
  );
  await input(page, "Site address").fill("tena-copy");
  await button(page, "Create draft").click();
  await expect(input(page, "Current pharmacy")).toHaveValue("tena-copy");
  await expect(input(page, "Headline")).toHaveValue("Tena market");
  await expect(page.locator(".cmsState")).toHaveText("Unpublished");
  await button(page, "Publish").click();
  await page.goto("/pharmacy/tena-copy");
  await expect(page.locator("h1")).toHaveText("Tena market");
  await expect(page.locator("#home")).toHaveCSS("color", "rgb(0, 85, 68)");
  await page.goto("/pharmacy/tena");
  await expect(page.locator("h1")).toHaveText("Tena");
});

test("Taking Gelead offline covers its old links but leaves unrelated sites online", async ({
  page,
  context,
}) => {
  await page.goto("/dashboard?edit=website");
  await button(page, "Unpublish").click();
  await button(page, "Confirm").click();
  const visitor = await context.newPage();
  for (const path of ["/", "/3", "/pharmacy/gelead"]) {
    await visitor.goto(path);
    await expect(visitor.locator("h1")).toHaveText("Site unavailable");
  }
  await visitor.goto("/pharmacy/tena");
  await expect(visitor.locator("h1")).toHaveText("Tena");
  await button(page, "Publish").click();
  await visitor.goto("/");
  await expect(visitor.locator("h1")).toHaveText("Gelead");
});
