import { test, expect } from "@playwright/test";
const routes = ["/", "/2", "/3", "/4"];
const headings = ["Gelead", "Find your", "The human", "What brings"];

test("The site icon resolves and unknown designs return 404", async ({
  request,
}) => {
  const icon = await request.get("/favicon.ico");
  expect(icon.status()).toBe(200);
  expect(icon.headers()["content-type"]).toMatch(/^image\//);
  for (const path of ["/5", "/02", "/missing", "/dashboard/3"]) {
    expect((await request.get(path)).status()).toBe(404);
  }
});

for (const [i, path] of routes.entries()) {
  test(
    "Design " +
      (i + 1) +
      " handles common questions, maps and its service directory",
    async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(path);
      await expect(page.locator("h1")).toContainText(headings[i]);
      await expect(page.locator(".concepts [aria-current]")).toHaveText(
        "0" + (i + 1),
      );
      await page.locator(".links").getByText("FAQs").click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toHaveAccessibleName("Common questions");
      await dialog.locator("summary").first().click();
      await expect(dialog.locator("details[open] p")).toBeVisible();
      await dialog.locator("summary").last().click();
      await expect(dialog.locator("details[open]")).toHaveCount(1);
      await dialog.getByText("Find a branch").click();
      await expect(dialog.locator("a")).toHaveCount(2);
      await expect(dialog.locator("a").first()).toHaveAttribute(
        "href",
        /maps\/search.+Mebrat%20Hayil/,
      );
      await expect(dialog.locator("a").last()).toHaveAttribute(
        "href",
        /maps\/search.+Wollo%20Sefer/,
      );
      await page.keyboard.press("Escape");
      await expect(dialog).not.toBeVisible();
      await page.locator(".links").getByText("Services").click();
      if (i === 2) {
        for (const el of await page.locator(".index summary").all()) {
          await el.click();
          await expect(page.locator(".index details[open] p")).toBeVisible();
        }
      } else {
        await page
          .locator(i === 0 ? ".blueRows button" : ".serviceList button")
          .first()
          .click();
        await expect(dialog).toHaveAccessibleName("Prescriptions");
        await dialog.getByText("All services").click();
        await expect(dialog.locator(".serviceList button")).toHaveCount(4);
        await dialog.getByRole("button", { name: "Close" }).click();
      }
      expect(errors).toEqual([]);
    },
  );
  test(
    "Design " +
      (i + 1) +
      " fits in English and Amharic on phones, tablets and large screens",
    async ({ page }) => {
      await page.goto(path);
      for (const lang of ["en", "am"]) {
        if (lang === "am") {
          await page.getByRole("button", { name: "Language" }).click();
          await page.getByText("አማርኛ", { exact: true }).click();
          await expect(page.locator("html")).toHaveAttribute("lang", lang);
        }
        await page.evaluate(() => document.fonts.ready);
        for (const width of [
          320, 375, 390, 525, 650, 720, 768, 880, 944, 1024, 1366, 1440, 1920,
        ]) {
          await page.setViewportSize({
            width,
            height: width > 800 ? 800 : 844,
          });
          const overflow = await page.evaluate(() =>
            Array.from(
              document.querySelectorAll<HTMLElement>(
                "body,header,h1,h2,.routeSheet,.chooser,.serviceList,.bluePlaces,.blueTag,.index,.folio",
              ),
            )
              .filter((el) => el.scrollWidth > el.clientWidth + 5)
              .map((el) => [
                el.tagName,
                el.className,
                el.scrollWidth,
                el.clientWidth,
              ]),
          );
          expect.soft(overflow, lang + " " + width).toEqual([]);
        }
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole("button", { name: "ምናሌ" }).click();
      await page.locator(".links").getByText("ጥያቄዎች").click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator(".links")).not.toBeVisible();
    },
  );
}
test("The city zooms in from either location control, returns to both and offers a checklist", async ({
  page,
}) => {
  await page.goto("/2");
  await page.locator(".pin0").click();
  await expect(page.locator(".mapsGo")).toHaveAttribute(
    "href",
    /Mebrat%20Hayil/,
  );
  await page.locator(".returnMap").click();
  await page.locator(".destinations button").last().click();
  await expect(page.locator(".mapsGo")).toHaveAttribute(
    "href",
    /Wollo%20Sefer/,
  );
  await page.locator(".locate").click();
  await expect(page.locator(".atlas")).toHaveClass(/overview/);
  await page.locator(".mainVisit").click();
  await page.getByRole("checkbox").first().check();
  await expect(page.getByRole("checkbox").first()).toBeChecked();
});
test("The photo essay loops, accepts arrow keys and can be dragged", async ({
  page,
}) => {
  await page.goto("/3");
  const caption = page.locator(".filmCaption");
  await page.getByRole("button", { name: "Previous photograph" }).click();
  await expect(caption).toContainText("A prescription");
  await page.locator(".film").press("ArrowLeft");
  await expect(caption).toContainText("small things");
  await page.mouse.move(700, 440);
  await page.mouse.down();
  await page.mouse.move(400, 440, { steps: 6 });
  await page.mouse.up();
  await expect(caption).toContainText("A prescription");
  await page.getByRole("button", { name: "Next photograph" }).click();
  await expect(caption).toContainText("A pharmacist");
});
test("The 3D service guide lets visitors move through all four services", async ({
  page,
}) => {
  await page.goto("/4");
  await expect(
    page.locator(".stage canvas, .stage .backup:visible").first(),
  ).toBeVisible();
  if (await page.locator(".stage.active").count()) {
    await page.getByRole("button", { name: "Start motion" }).click();
    await page.getByRole("button", { name: "Pause motion" }).click();
    const bounds = await page.locator(".stage canvas").boundingBox();
    if (bounds) {
      const x = bounds.x + bounds.width / 2,
        y = bounds.y + bounds.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 100, y + 25, { steps: 4 });
      await page.mouse.up();
    }
  }
  for (const [i, name] of [
    "Prescriptions",
    "Refills",
    "Pharmacist advice",
    "Health essentials",
  ].entries()) {
    await page.locator(".options button").nth(i).click();
    await expect(page.locator("h1")).toHaveText(name);
    await page.locator(".orbGo").click();
    await expect(page.getByRole("dialog")).toHaveAccessibleName(
      "Find a branch",
    );
    await page.keyboard.press("Escape");
    await page.locator(".orbBack").click();
  }
});
test("Language persists across design changes, reload and browser history", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Language" }).click();
  await page.getByText("አማርኛ", { exact: true }).click();
  for (const i of [1, 2, 3, 0]) {
    await page.locator(".concepts a").nth(i).click();
    await expect(page.locator(".d" + (i + 1))).toHaveAttribute("lang", "am");
    await expect(page.locator("h1")).toBeInViewport();
  }
  await page.goBack();
  await expect(page.locator(".d4")).toHaveAttribute("lang", "am");
  await page.getByRole("button", { name: "ቋንቋ" }).click();
  await page.getByText("English", { exact: true }).click();
  await page.reload();
  await expect(page.locator("h1")).toContainText("What brings");
  await page.getByRole("button", { name: "Minimize design switcher" }).click();
  await expect(page.locator(".concepts a")).toHaveCount(0);
  await page.getByRole("button", { name: "Show designs" }).click();
  await expect(page.locator(".concepts a")).toHaveCount(4);
});

test("The service guide works without WebGL", async ({ page }) => {
  await page.addInitScript(() => {
    const proto = HTMLCanvasElement.prototype;
    proto.getContext = new Proxy(proto.getContext, {
      apply(target, canvas, args) {
        if (String(args[0]).includes("webgl")) {
          document.documentElement.dataset.webgl = "unavailable";
          return null;
        }
        return Reflect.apply(target, canvas, args);
      },
    });
  });
  await page.goto("/4");
  await expect(page.locator("html")).toHaveAttribute(
    "data-webgl",
    "unavailable",
  );
  await expect(page.locator(".stage .backup")).toBeVisible();
  await expect(page.locator(".controls")).toBeHidden();
  await page.locator(".options button").last().click();
  await expect(page.locator("h1")).toHaveText("Health essentials");
  await page.locator(".orbGo").click();
  await expect(page.getByRole("dialog")).toHaveAccessibleName("Find a branch");
});
