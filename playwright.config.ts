import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/smoke",
  use: { browserName: "chromium" },
  webServer: [
    {
      command:
        "pnpm --filter @puzivo/web preview --host 127.0.0.1 --port 47131 --strictPort",
      url: "http://127.0.0.1:47131",
    },
    {
      command:
        "pnpm --filter @puzivo/admin preview --host 127.0.0.1 --port 47132 --strictPort",
      url: "http://127.0.0.1:47132",
    },
  ],
});
