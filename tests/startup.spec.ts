import { test } from "./database";
import { expect, type Page } from "@playwright/test";
import { decision } from "../components/dashboard/decisions";
import { example, type Ticket } from "../scripts/fixtures";

const nav = (p: Page, name: string) =>
  p.locator(".rail nav").getByText(name, { exact: true }).click();
const role = async (p: Page, name: string) => {
  await p.locator(".who").click();
  await p.locator(".roleList").getByText(name, { exact: true }).click();
};
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const admin = "/dashboard?edit=website";
test("CMS separates drafts and publications, handles literal text, updates other tabs and can undo", async ({
  page,
  context,
}) => {
  await page.goto(admin);
  const preview = page.frameLocator("iframe").first();
  const site = await context.newPage();
  await site.goto("/");
  const headline = "Care {at} home";
  await page.getByLabel("Headline").fill(headline);
  await expect(preview.locator("h1")).toHaveText(headline);
  await button(page, "Save draft").click();
  await expect(site.locator("h1")).toHaveText("Gelead");
  await page.goto(admin);
  await expect(page.getByLabel("Headline")).toHaveValue(headline);
  await button(page, "Publish").click();
  await expect(site.locator("h1")).toHaveText(headline);
  await button(page, "Undo publish").click();
  await button(page, "Confirm").click();
  await expect(site.locator("h1")).toHaveText("Gelead");
  await site.close();
});
test("CMS edits every theme, branches, images, and both languages independently", async ({
  page,
}) => {
  await page.goto("/dashboard/2?role=admin");
  await button(page, "Edit landing page").click();
  const section = page.getByLabel("Section", { exact: true });
  const frame = page.frameLocator("iframe").first();
  await page.getByLabel("Introduction").fill("Local help every day.");
  await button(page, "አማ").click();
  await page.getByLabel("Introduction").fill("እንኳን ደህና መጡ");
  await expect(frame.locator(".blueTag p")).toHaveText("እንኳን ደህና መጡ");
  await button(page, "EN").click();
  await section.selectOption("photos");
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles("public/images/lookup.webp");
  await expect(frame.locator(".bottle img")).toHaveAttribute(
    "src",
    /^data:image/,
  );
  await section.selectOption("branches");
  await page.getByLabel("Opening hours").first().fill("09:00–19:00");
  await page
    .getByLabel("Phone", { exact: true })
    .first()
    .fill("+251 000 000 000");
  await expect(frame.locator("dialog")).toContainText("09:00–19:00");
  await section.selectOption("hero");
  const design = page.getByLabel("Landing design");
  for (const [n, title] of [
    [2, "Find us"],
    [3, "Our team"],
    [4, "How can we help?"],
  ] as const) {
    await design.selectOption(String(n));
    await page.getByLabel(n === 4 ? "Headline" : "First line").fill(title);
    await expect(frame.locator("h1")).toContainText(title);
  }
  await button(page, "Publish").click();
  await page.goto("/2");
  await expect(page.locator("h1")).toContainText("Find us");
  await page.goto("/3");
  await expect(page.locator("h1")).toContainText("Our team");
  await page.goto("/4");
  await expect(page.locator("h1")).toContainText("How can we help?");
  await page.goto("/");
  await expect(page.locator(".blueTag p")).toHaveText("Local help every day.");
  await page.locator(".mainVisit").click();
  await expect(page.locator("dialog .contactNumber")).toHaveAttribute(
    "href",
    "tel:+251000000000",
  );
});
test("Admin edits staff and restores the database snapshot", async ({
  page,
}) => {
  await page.goto("/dashboard?role=admin");
  await nav(page, "Backups");
  await button(page, "Create backup").click();
  await button(page, "Confirm").click();
  await nav(page, "Users");
  await button(page, "Add staff").click();
  await page.getByLabel("Full name").fill("Sample Employee");
  await button(page, "Save changes").click();
  await expect(page.locator("tbody")).toContainText("Sample Employee");
  await nav(page, "Backups");
  await button(page, "Restore backup").click();
  await button(page, "Confirm").click();
  await nav(page, "Users");
  await expect(page.locator("tbody")).not.toContainText("Sample Employee");
});
test("Invalid CSV does not change stock. A valid import reaches lookup, split checkout and register", async ({
  page,
}) => {
  await page.goto("/dashboard?role=admin");
  await nav(page, "Products");
  await button(page, "Import CSV").click();
  const csv = (code: string) => ({
    name: "items.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Name,Barcode,Category,Cost,Price,Stock,Expiry,Shelf,Minimum,Rx,Controlled,Pack,VAT\nDemo product," +
        code +
        ",Sample,5,12.50,25,2030-05-01,A9,3,Yes,Yes,2,15",
    ),
  });
  await page.locator("input[type=file]").setInputFiles(csv("880000"));
  await expect(page.locator("dialog").getByRole("alert")).toContainText(
    "Barcode already",
  );
  await expect(button(page, "Import products")).toBeDisabled();
  await page.locator("input[type=file]").setInputFiles(csv("555777|777555"));
  await button(page, "Import products").click();
  await expect(page.locator("dialog")).toHaveCount(0);
  await role(page, "Pharmacist");
  await page.locator("#findMedicine").fill("777555");
  await page.locator(".results button").first().click();
  await expect(page.locator("dialog")).toContainText("25");
  await button(page, "Start sale with this item").click();
  await page.locator(".cart select").first().selectOption("Selam Tadesse");
  await page.getByRole("checkbox", { name: /link a prescription/ }).check();
  await expect(page.locator(".cart .primary")).toBeDisabled();
  await page.getByLabel("Prescriber ID").fill("DEMO-R");
  await page.locator(".cart select").last().selectOption("Split payment");
  await page.getByLabel("Cash amount").fill("5");
  await expect(page.locator(".cart .primary")).toBeDisabled();
  await page.getByLabel("Reference", { exact: true }).fill("LOCAL");
  await page.keyboard.press("F4");
  await expect(page.locator("dialog")).toContainText("7.50 ETB");
  await expect(page.locator("dialog")).toContainText("VAT included");
  await page.keyboard.press("Escape");
  await nav(page, "Drug register");
  await expect(page.locator("tbody")).toContainText("DEMO-R");
  await expect(page.locator("tbody")).toContainText("24");
});
test("Customer, refill consent, flag review, credit limit and settlement use the same account", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await nav(page, "Customers");
  await button(page, "New customer").click();
  await page.getByLabel("Customer name").fill("Demo User");
  await page.getByLabel(/Credit limit/).fill("200");
  await page.getByLabel("Refill reminder consent").selectOption("SMS");
  await page.getByLabel("Flag a product for review").selectOption("0");
  await button(page, "Save changes").click();
  await page.getByText("Refills due").click();
  await page.getByText("Demo User").click();
  await button(page, "Log reminder").click();
  await expect(page.locator("dialog")).toContainText("Reminder logged");
  await page.keyboard.press("Escape");
  await page.keyboard.press("F2");
  await page.locator(".catalog button").first().click();
  await page.locator(".cart select").first().selectOption("Demo User");
  await page.locator(".cart select").last().selectOption("Credit");
  await expect(page.locator(".cart .primary")).toBeDisabled();
  await page.getByRole("checkbox", { name: /Review customer/ }).check();
  await page.locator(".basket .d-round").last().click();
  await expect(page.locator(".cart")).toContainText("Credit limit exceeded");
  await page.locator(".basket .d-round").first().click();
  await page.getByRole("checkbox", { name: /Review customer/ }).check();
  await page.keyboard.press("F4");
  await expect(page.locator("dialog")).toContainText("185.00");
  await page.keyboard.press("Escape");
  await nav(page, "Customers");
  await page.getByText("Demo User").click();
  await button(page, "Collect payment").click();
  await button(page, "Record payment").click();
  await expect(button(page, "Collect payment")).toHaveCount(0);
  await expect(page.locator("dialog")).toContainText("Payments received");
});
test("New prescriptions reach the queue and a manager refund reverses the batch", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await nav(page, "Prescriptions");
  await button(page, "New prescription").click();
  await page.getByLabel("Prescriber ID").fill("DEMO-941");
  await button(page, "Add item").click();
  await button(page, "Add to queue").click();
  await page.getByText("RX-1053").click();
  await expect(page.locator("dialog")).toContainText("DEMO-941");
  await page.keyboard.press("Escape");
  await page.keyboard.press("F2");
  await page.locator(".catalog .quickRow").first().click();
  await page.keyboard.press("F4");
  await button(page, "Request refund").click();
  await role(page, "Manager");
  await nav(page, "Requests");
  await page.locator("tbody tr").first().click();
  await expect(page.locator("dialog")).toContainText("SL-");
  await button(page, "Approve").click();
  await nav(page, "Sales");
  await page.locator(".filters input").fill("REF-RQ");
  await expect(page.locator("tbody")).toContainText("-185.00");
  await nav(page, "Inventory");
  await page.locator("tbody tr").first().click();
  await expect(page.locator("dialog")).toContainText("+1 → 38");
});
test("Branch transfer posts both ends once and stale counts fail", () => {
  const request = example.tickets[0];
  const out = decision(
    example,
    { ...request, status: "Approved" },
    "In transit",
  );
  if (!("patch" in out)) throw Error(out.error);
  const sent = { ...example, ...out.patch };
  const incoming = decision(
    sent,
    { ...request, status: "In transit" },
    "Received",
  );
  if (!("patch" in incoming)) throw Error(incoming.error);
  expect(incoming.patch.stock![0].branch).toBe(1);
  expect(
    decision(sent, { ...request, status: "Received" }, "Received"),
  ).toHaveProperty("error");
  const count = (rows: typeof example.stock) =>
    rows.reduce((n, b) => n + b.qty, 0);
  expect(count(incoming.patch.stock!)).toBe(count(example.stock));
  const stale: Ticket = { ...request, type: "Stock count", countedFrom: 999 };
  expect(decision(example, stale, "Approved")).toHaveProperty("error");
});

test("FAQ drafts survive navigation and publication is shared between designs", async ({
  page,
}) => {
  await page.goto(admin);
  const faq = page.getByLabel("Section", { exact: true });
  await faq.selectOption("faq");
  await button(page, "Add question").click();
  await page
    .getByRole("textbox", { name: "Question", exact: true })
    .last()
    .fill("Where can I ask about hours?");
  await page
    .getByRole("textbox", { name: "Answer", exact: true })
    .last()
    .fill("Open the branch directory.");
  await nav(page, "Users");
  await nav(page, "Landing page");
  await faq.selectOption("faq");
  await expect(
    page.getByRole("textbox", { name: "Answer", exact: true }).last(),
  ).toHaveValue("Open the branch directory.");
  await button(page, "Publish").click();
  await page.goto("/3");
  await page.locator(".links").getByText("FAQs").click();
  await page
    .locator("dialog")
    .getByText("Where can I ask about hours?")
    .click();
  await expect(page.getByText("Open the branch directory.")).toBeVisible();
});
test("A manual order moves through supplier confirmation, tracking and receiving", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await role(page, "Store keeper");
  await nav(page, "Purchasing");
  await button(page, "New order").click();
  await button(page, "Add item").click();
  await button(page, "Add item").click();
  await page.getByText("Create draft ·").click();
  await page.locator("tbody tr").first().click();
  await button(page, "Edit order").click();
  await expect(page.locator(".orderLine")).toHaveCount(2);
  await page.locator(".orderLine").first().getByText("Remove").click();
  await page.locator(".orderLine input").fill("7");
  await page.getByText("Save draft ·").click();
  await page.locator("tbody tr").first().click();
  await expect(page.locator("dialog")).toContainText("Draft");
  await expect(page.locator("dialog")).toContainText("7 ×");
  await button(page, "Send order").click();
  await role(page, "Supplier");
  await nav(page, "Purchasing");
  await page.locator("tbody tr").first().click();
  await page
    .getByLabel("Delivery date")
    .fill(new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10));
  await page.getByLabel("Invoice reference").fill("INV-DEMO");
  await page
    .getByLabel(/Unit price/)
    .first()
    .fill("12.34");
  await button(page, "Save prices and delivery").click();
  await page.locator("tbody tr").first().click();
  await button(page, "Confirm order").click();
  await role(page, "Store keeper");
  await nav(page, "Receiving");
  await page.locator("tbody tr").first().click();
  await expect(page.locator("dialog")).toContainText("INV-DEMO");
  await expect(page.locator("dialog")).toContainText("12.34");
  await page.locator("dialog").getByText("Receive goods").click();
  await page.getByLabel("Expiry", { exact: true }).fill("2030-12-31");
  await page.locator("dialog .primary").click();
  await expect(page.locator("tbody tr").first()).toContainText("GR-");
});
