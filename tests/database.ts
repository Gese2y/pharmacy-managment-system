import { test as base } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

// Restore only the disposable fixture database. Never reset the app database.
export const test = base.extend<{ database: void }>({
  database: [
    async ({ page }, use) => {
      if (!process.env.TEST_SNAPSHOT)
        throw Error(
          "Run database tests on gelead_test with TEST_SNAPSHOT set. See README.",
        );
      execFileSync(
        "mysql",
        ["-u", process.env.MYSQL_USER || "root", "gelead_test"],
        { input: readFileSync(process.env.TEST_SNAPSHOT) },
      );
      const session = await page.request.post("/api/v1/session", {
        headers: {
          Origin: new URL(process.env.BASE_URL || "http://127.0.0.1:3097")
            .origin,
          "X-Pharmacy": "1",
        },
        data: { role: "Pharmacist" },
      });
      if (!session.ok()) throw Error("Isolated test session unavailable");
      page.on("pageerror", (e) => console.error(e.message));
      await use();
    },
    { auto: true },
  ],
});
