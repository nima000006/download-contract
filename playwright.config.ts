import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:4178",
    browserName: "chromium",
    acceptDownloads: true,
    launchOptions: { executablePath: process.env.CHROMIUM_EXECUTABLE || undefined }
  },
  webServer: {
    command: "npm run preview -- --port 4178 --strictPort",
    url: "http://127.0.0.1:4178",
    reuseExistingServer: false
  }
});
