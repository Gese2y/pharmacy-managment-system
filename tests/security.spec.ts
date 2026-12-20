import { test } from "./database";
import { expect } from "@playwright/test";
import type { Example } from "../components/dashboard/data";
const headers = {
  "X-Pharmacy": "1",
  Origin: new URL(process.env.BASE_URL || "http://127.0.0.1:3097").origin,
};
test("Signed-out users reach the sign-in form and logout closes the old session", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await page.locator(".who").click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("Staff ID")).toBeVisible();
  expect((await page.request.get("/api/v1/workspace")).status()).toBe(401);
  const r = await page.goto("/dashboard/2?role=admin");
  await expect(page).toHaveURL(/\/signin/);
  expect(r?.headers()["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
  expect(r?.headers()["x-content-type-options"]).toBe("nosniff");
});
test("Literal customer text stays text, and a repeated payment cannot issue more units", async ({
  page,
}) => {
  const req = page.request;
  const state = async () =>
    (await (await req.get("/api/v1/workspace")).json()) as Example;
  const post = (
    s: Example,
    path: string,
    key: string,
    action: string,
    fields: object,
  ) =>
    req.post("/api/v1/" + path, {
      headers,
      data: {
        actorID: s.actor.ID,
        revision: s.revision,
        branch: 0,
        action,
        key,
        ...fields,
      },
    });
  const first = await state();
  const name = "O'Neil <b>Counter</b>";
  expect(
    (
      await post(first, "customers", name, "Customer added", {
        customer: { name, limit: 0, channel: "None" },
      })
    ).ok(),
  ).toBeTruthy();
  await page.goto("/dashboard");
  await page
    .locator(".rail nav")
    .getByText("Customers", { exact: true })
    .click();
  await expect(page.locator("tbody")).toContainText(name);
  const s = await state();
  const sale = {
    method: "Telebirr",
    customer: "Walk-in",
    lines: [{ id: 0, qty: 1 }],
    total: s.products[0].price,
    tenders: [
      {
        method: "Telebirr",
        amount: s.products[0].price,
        ref: "test-payment-once",
      },
    ],
  };
  expect(
    (await post(s, "sales", "SL-unique", "Sale recorded", { sale })).status(),
  ).toBe(200);
  const posted = await state();
  expect(
    (
      await post(posted, "sales", "SL-repeat", "Sale recorded", { sale })
    ).status(),
  ).toBe(409);
  const still = await state();
  expect(still.stock).toEqual(posted.stock);
  expect(still.sales).toHaveLength(posted.sales.length);
  expect(JSON.stringify(still)).not.toContain("test-payment-once");
});
test("Encrypted backup has no plaintext records and cannot rewind a sale", async ({
  page,
}) => {
  const req = page.request;
  const login = async (role: string) => {
    await req.post("/api/v1/session", { headers, data: { role } });
    return (await (await req.get("/api/v1/workspace")).json()) as Example;
  };
  const post = (s: Example, path: string, action: string, extra = {}) =>
    req.post("/api/v1/" + path, {
      headers,
      data: {
        actorID: s.actor.ID,
        revision: s.revision,
        branch: 0,
        action,
        key: "SL-guard",
        ...extra,
      },
    });
  const admin = await login("System admin");
  expect((await post(admin, "backup", "Create backup")).status()).toBe(200);
  const envelope = await (await req.get("/api/v1/backup")).json();
  expect(Object.keys(envelope).sort()).toEqual(["date", "sealed"]);
  const ph = await login("Pharmacist");
  const total = ph.products[0].price;
  expect(
    (
      await post(ph, "sales", "Sale recorded", {
        sale: {
          method: "Cash",
          customer: "Walk-in",
          lines: [{ id: 0, qty: 1 }],
          total,
          tenders: [{ method: "Cash", amount: total }],
        },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await post(await login("System admin"), "restore", "Restore backup")
    ).status(),
  ).toBe(409);
  expect(
    (await login("Pharmacist")).sales.some((s) => s.key === "SL-guard"),
  ).toBe(true);
});
