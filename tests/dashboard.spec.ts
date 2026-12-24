import { test } from "./database";
import { expect, type Page } from "@playwright/test";
import { dayLabel } from "../components/dashboard/data";
const role = async (page: Page, name: string) => {
  await page.getByRole("button", { name: "Switch role" }).click();
  await page.locator(".roleList").getByText(name, { exact: true }).click();
  await expect(page.locator(".who")).toContainText(name);
};
const nav = async (page: Page, name: string) =>
  page.locator(".rail nav").getByText(name, { exact: true }).click();
test("Calendar labels match the Ethiopian New Year boundary", () => {
  expect(dayLabel("2026-09-11", 0, false, true, true)).toContain("2019");
  expect(dayLabel("2026-09-11", -1, false, true, true)).toContain("2018");
});
test("Cobalt opens the dashboard and the layout choice preserves branch, language and period", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Staff dashboard" }).click();
  await expect(page.locator(".pharmacy")).toBeVisible();
  await role(page, "Manager");
  await page.getByLabel("Branch", { exact: true }).selectOption("0");
  await expect(page.locator(".plotKeys")).not.toContainText("Wollo");
  await page.getByRole("button", { name: "30 days" }).click();
  const total = await page.locator(".plotSum").textContent();
  await page.locator(".d-lang").click();
  await page.locator(".layoutSwitch a").last().click();
  await expect(page.locator(".vista")).toHaveAttribute("lang", "am");
  await page.locator(".d-lang").click();
  await expect(page.locator(".plotSum")).toHaveText(total!);
  await expect(page.locator(".period [aria-pressed=true]")).toHaveText(
    "30 days",
  );
  await expect(page.locator(".scope select")).toHaveValue("0");
  await page.locator(".scope select").selectOption("-1");
  await expect(page.locator(".comparison")).toContainText("Wollo Sefer");
  await page.locator(".movers .textLink").click();
  await expect(page.locator("button.moverRow")).toHaveCount(10);
  await page.locator("button.moverRow").first().click();
  await expect(page.getByRole("dialog")).toContainText("Paracetamol");
  await page.locator("dialog .quickRow").first().click();
  await expect(page.getByRole("dialog")).toContainText("Movements");
});
test("Branch totals reconcile with both designs and stock opens filtered batches", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await role(page, "Manager");
  const value = async () =>
    Number(
      (await page.locator(".metric>strong").first().innerText()).replace(
        /\D/g,
        "",
      ),
    );
  const both = await value();
  const pick = page.locator(".scope select");
  await pick.selectOption("0");
  await expect(page.locator(".plotKeys")).not.toContainText("Wollo Sefer");
  const first = await value();
  await pick.selectOption("1");
  await expect(page.locator(".plotKeys")).not.toContainText("Mebrat Hayil");
  expect(first + (await value())).toBe(both);
  await page.locator(".risk").click();
  await expect(page.locator(".filters select")).toHaveValue("Near expiry");
  await expect(page.locator("tbody tr")).not.toHaveCount(0);
  expect(await page.locator("tbody").innerText()).not.toContain("Mebrat Hayil");
  await page.locator(".filters input").fill("nosuchbatch");
  await expect(page.getByText("No matching records")).toBeVisible();
  await page.locator(".filters input").fill("");
  await page.locator("tbody tr").first().click();
  await expect(page.locator("dialog")).toContainText("Minimum stock");
  await page.keyboard.press("Escape");
  await nav(page, "Alerts");
  await page.getByText("Mark all read").click();
  await expect(page.locator(".bell i")).toHaveCount(0);
});
test("A manager can review an approval, reply and export reports", async ({
  page,
}) => {
  await page.goto("/dashboard/2");
  await role(page, "Manager");
  await page.locator(".requestRow").first().click();
  await page.locator("dialog input").fill("Checked sample request");
  await page.getByText("Add reply").click();
  await expect(page.locator("dialog")).toContainText("Checked sample request");
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(page.locator(".requestRow")).toHaveCount(3);
  await page.reload();
  await expect(page.locator(".requestRow")).toHaveCount(3);
  await page.getByText("Export report").click();
  await page
    .locator(".reportControls select")
    .first()
    .selectOption("Top movers");
  const file = page.waitForEvent("download");
  await page.getByText("CSV", { exact: true }).click();
  expect((await file).suggestedFilename()).toContain("Top-movers");
  await page.getByText("Full report").click();
  for (const name of await page
    .locator(".reportControls select:first-child option")
    .allTextContents()) {
    await page.locator(".reportControls select:first-child").selectOption(name);
    await expect(page.locator(".dataPanel h2")).toContainText(name);
    await expect(page.locator("tbody tr").first()).toBeVisible();
  }
});
test("Store keeper drafts POs by supplier, sends one and receives stock", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await role(page, "Store keeper");
  await nav(page, "Purchasing");
  await page.getByRole("button", { name: "Reorder", exact: true }).click();
  await expect(page.locator("h1")).toHaveText("Reorder");
  await page.getByRole("button", { name: /^Create \d+ drafts?$/ }).click();
  await expect(page.locator(".poCard.c-Draft")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator("tbody tr").first().click();
  await page.getByRole("button", { name: "Send order" }).click();
  // Unconfirmed orders cannot be received, and Inventory links to orders ready to receive.
  await expect(page.locator(".poHead .status")).toHaveText("Sent");
  await expect(page.locator(".poSide")).not.toContainText("Receive goods");
  await expect(page.locator(".rail nav")).not.toContainText("Inventory");
  await nav(page, "Stock counts");
  await page.getByText("Receive goods", { exact: true }).click();
  await expect(page.locator(".d-modal[open]")).toHaveCount(0);
  await expect(page.locator(".dataPanel h2")).toContainText("Purchase orders");
  await expect(page.locator(".poCard.c-Confirmed")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(".rail nav")).not.toContainText("Receiving");
  // The status filter narrows the list to one exact status.
  await page.locator(".poCard.c-All").click();
  await page.getByLabel("Status", { exact: true }).selectOption("Sent");
  await expect(page.locator("tbody tr")).not.toHaveCount(0);
  for (const status of await page.locator("tbody .status").allTextContents())
    expect(status).toBe("Sent");
  await role(page, "Supplier");
  await expect(page.locator(".pending").first()).toContainText("Abay Medical");
  await expect(page.locator(".pending").first()).not.toContainText(
    "Kora Supply",
  );
  await page
    .locator(".pending .requestRow")
    .filter({ hasText: "Sent" })
    .first()
    .click();
  await page.getByRole("button", { name: "Confirm order" }).click();
  await expect(page.locator(".poHead .status")).toHaveText("Confirmed");
  await nav(page, "Overview");
  await expect(page.locator(".pending").first()).toContainText("Confirmed");
});
test("Store keeper filters products, edits a price and adds a product on their own pages", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await role(page, "Store keeper");
  await nav(page, "Products");
  // Low stock lists only products at or below their minimum, each marked Low.
  await page.locator(".poCard.pc-Lowstock").click();
  const rows = page.locator("tbody tr");
  const count = await rows.count();
  await expect(page.locator("tbody .chip.low")).toHaveCount(count);
  await page.locator(".poCard.pc-Inactive").click();
  for (const status of await page.locator("tbody .status").allTextContents())
    expect(status).toBe("Inactive");
  await page.locator(".poCard.pc-All").click();
  await rows.first().click();
  await expect(page.locator("h1")).toHaveText("Edit product");
  await expect(page.locator(".d-modal[open]")).toHaveCount(0);
  const save = page.getByRole("button", { name: "Save changes" });
  await expect(save).toBeDisabled();
  await expect(page.getByLabel("Unit cost", { exact: true })).toHaveAttribute(
    "readonly",
    "",
  );
  const price = page.getByLabel("Selling price", { exact: true });
  await price.fill("777.25");
  await expect(page.locator(".changes")).toContainText("777.25");
  await save.click();
  await expect(page.locator("h1")).toHaveText("Products");
  await expect(page.locator("tbody")).toContainText("777.25");

  await page.getByRole("button", { name: "New product", exact: true }).click();
  await expect(page.locator("h1")).toHaveText("New product");
  const add = page.getByRole("button", { name: "Add product" });
  await expect(add).toBeDisabled();
  await page.getByLabel("Product name", { exact: true }).fill("Page product");
  const codes = page.getByLabel("Barcodes", { exact: true });
  await codes.fill("PAGE-1");
  await codes.press("Enter");
  await codes.fill("PAGE-2");
  await codes.press("Enter");
  await expect(page.locator(".codeChip")).toHaveCount(2);
  await page.getByLabel("Unit cost", { exact: true }).fill("10");
  await page.getByLabel("Selling price", { exact: true }).fill("15");
  await expect(page.locator(".profit")).toContainText("5.00 ETB");
  await page.getByLabel("Shelf", { exact: true }).fill("P-1");
  await add.click();
  await expect(page.locator("h1")).toHaveText("Products");
  await page.getByLabel("Search records").fill("PAGE-2");
  await expect(page.locator("tbody")).toContainText("Page product");
});
test("Dispensed prescriptions show page totals and the chosen receipt beside the table", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await nav(page, "Prescriptions");
  await page.getByRole("button", { name: /^Dispensed/ }).click();
  const rows = page.locator(".rxBody tbody tr");
  await expect(rows).not.toHaveCount(0);
  await expect(page.locator(".rxStats")).toContainText(
    new RegExp("page" + (await rows.count()) + "\\s*receipts"),
  );
  const second = rows.nth(1);
  const receipt = (await second.locator("td").first().innerText()).trim();
  await second.click();
  await expect(second).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".rxCard")).toContainText(receipt);
  await page.getByRole("button", { name: "Open sale" }).click();
  await expect(page.getByRole("dialog")).toContainText(receipt);
});
test("Cashier demo handles OTC, payment reference, receipt and cash shift", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await role(page, "Cashier");
  await expect(page.locator(".scope select")).toHaveCount(0);
  await page.keyboard.press("F2");
  await expect(page.locator(".catalog")).not.toContainText("Amoxicillin");
  await page.locator(".filters input").fill("880000");
  await page.keyboard.press("Enter");
  await page.locator(".cart select").last().selectOption("Telebirr");
  await expect(page.locator(".cart .primary")).toBeDisabled();
  await page.locator(".cart input").fill("DEMO");
  await page.keyboard.press("F4");
  await expect(page.locator("dialog")).toContainText("SL-");
  await page.keyboard.press("Escape");
  await nav(page, "Cash drawer");
  await page.locator(".d-form input").fill("500");
  await page.locator(".d-form button").click();
  await expect(page.locator(".settingsBox")).toContainText("Expected cash");
  await page.locator(".d-form input").fill("490");
  await page.locator(".d-form button").click();
  await expect(page.locator(".settingsBox")).toContainText("-10.00");
});
test("Pharmacist preview requires a linked sample prescription and generates an audit entry", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await role(page, "Pharmacist");
  await page.getByText("New sale").click();
  await page
    .locator(".catalog")
    .getByText("Amoxicillin", { exact: false })
    .click();
  await expect(page.locator(".cart .primary")).toBeDisabled();
  await page.locator(".cart select").first().selectOption("Selam Tadesse");
  await page.getByRole("checkbox", { name: /link a prescription/ }).check();
  await page.locator(".cart .primary").click();
  await expect(page.locator("dialog")).toContainText("RX-SL-");
  await page.keyboard.press("Escape");
  await role(page, "System admin");
  await nav(page, "Audit log");
  await expect(page.locator("tbody")).toContainText("Sale recorded");
});
for (const path of ["/dashboard", "/dashboard/2"])
  test(
    path + " supports both languages on phones, tablets and laptops",
    async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (err) => errors.push(err.message));
      await page.goto(path);
      for (const lang of ["en", "am"]) {
        if (lang === "am") await page.locator(".d-lang").click();
        await page.evaluate(() => document.fonts.ready);
        for (const width of [
          320, 375, 390, 600, 740, 768, 800, 900, 1024, 1181, 1280, 1366, 1440,
          1920,
        ]) {
          await page.setViewportSize({
            width,
            height: width < 768 ? 844 : 800,
          });
          await expect(page.locator("#findMedicine")).toBeVisible();
          const bad = await page.evaluate(() =>
            Array.from(
              document.querySelectorAll(
                "body,.dashHead,.dayHead,.lookup,.boardSheet,.rxLine,.shiftNumbers,.counterHead,.rxTabs",
              ),
            )
              .filter((n) => n.scrollWidth > n.clientWidth + 3)
              .map((n) => n.className),
          );
          expect.soft(bad, width + " " + lang).toEqual([]);
        }
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator(".d-menu").click();
      await page
        .locator(".menuSheet")
        .getByText("ክምችት", { exact: true })
        .click();
      await expect(page.locator(".dataPanel")).toBeVisible();
      expect(errors).toEqual([]);
    },
  );

test("Counter workflows fit a 1366 by 768 screen and share updates between layouts", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/dashboard/2");
  await role(page, "Cashier");
  const total = await page.locator(".metric>strong").first().textContent();
  await page.getByText("New sale", { exact: true }).click();
  await page.locator(".catalog button").first().click();
  await page.locator(".cart select").last().selectOption("CBE Birr");
  await page.locator(".cart input").fill("TEST");
  await expect(page.locator(".cart .primary")).toBeInViewport({ ratio: 1 });
  expect(
    await page.evaluate(() => document.body.scrollHeight),
  ).toBeLessThanOrEqual(768);
  await page.keyboard.press("F4");
  await expect(page.locator("dialog")).toContainText("SL-");
  await page.keyboard.press("Escape");
  await page.locator(".layoutSwitch a").first().click();
  await expect(page.locator(".ledger")).toBeVisible();
  await expect(page.locator(".metric>strong").first()).not.toHaveText(total!);
  await page.keyboard.press("Control+k");
  await page.locator("dialog input").fill("SL-");
  await page.keyboard.press("Enter");
  await expect(page.locator("dialog")).toContainText("CBE Birr");
});
for (const path of ["/dashboard", "/dashboard/2"]) {
  test(
    path +
      " opens at the pharmacist counter and can sell a product found by barcode",
    async ({ page }) => {
      await page.goto(path);
      await expect(page.locator(".who")).toContainText("Pharmacist");
      const input = page.locator("#findMedicine");
      await expect(input).toBeEnabled();
      await page.keyboard.press("Control+k");
      await expect(input).toBeFocused();
      await input.fill("880000");
      await expect(page.locator(".results")).toContainText("Paracetamol");
      await input.press("Enter");
      await expect(page.getByRole("dialog")).toContainText("Shelf");
      await page.getByText("Start sale with this item").click();
      await expect(page.locator(".basket")).toContainText("Paracetamol");
      await page.keyboard.press("F4");
      await expect(page.getByRole("dialog")).toContainText("SL-");
    },
  );
}
test("Queue advances across layouts and is cleared only after checkout", async ({
  page,
}) => {
  await page.goto("/dashboard");
  const row = page.locator("button.rxLine").filter({ hasText: "RX-1048" });
  // Choosing a row shows that prescription beside the queue.
  await page.locator("button.rxLine").filter({ hasText: "RX-1050" }).click();
  await expect(page.locator(".pulseTicket")).toContainText("RX-1050");
  await expect(
    page.locator(".pulseTicket").getByRole("button", { name: "Hand over" }),
  ).toBeVisible();
  await row.click();
  await expect(page.locator(".pulseTicket")).toContainText("Selam Tadesse");
  await page.getByText("Start preparing").click();
  await expect(row).toContainText("Preparing");
  await page.getByRole("link", { name: "Design 2" }).click();
  await page.locator(".rxTabs").getByText("Preparing").click();
  await row.click();
  await page.getByText("Mark ready").click();
  await page.locator(".rxTabs").getByText("Ready").click();
  await row.click();
  await page.getByText("Go to checkout").click();
  await expect(page.locator(".basket .quickRow")).toHaveCount(2);
  await expect(page.locator(".cart select").first()).toHaveValue(
    "Selam Tadesse",
  );
  await page.keyboard.press("F4");
  await expect(page.getByRole("dialog", { name: "Receipt" })).toBeVisible();
  await expect(page.locator("dialog")).toContainText("Selam Tadesse");
  await page.keyboard.press("Escape");
  await page.locator(".backHome").click();
  await expect(page.locator("button.rxLine")).toHaveCount(4);
  await expect(row).toHaveCount(0);
  await page.locator(".watchLine").first().click();
  await expect(page.locator(".filters select")).toHaveValue("Out of stock");
});
