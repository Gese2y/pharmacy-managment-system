import { defineConfig } from "@playwright/test";
const baseURL = process.env.BASE_URL || "http://127.0.0.1:3097";
export default defineConfig({
  testDir: "tests",
  workers: 1,
  reporter: "list",
  use: {
    baseURL,
    channel: process.env.CHROME_CHANNEL || undefined,
    reducedMotion: "reduce",
  },
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: "npm run dev -- --hostname 127.0.0.1 --port 3097",
        url: baseURL,
        reuseExistingServer: true,
        timeout: 90000,
      },
});
