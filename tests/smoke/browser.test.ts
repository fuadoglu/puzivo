import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";

for (const { origin, title } of [
  { origin: "http://127.0.0.1:47131", title: "Tipsoo Lake" },
  { origin: "http://127.0.0.1:47132", title: "PUZIVO Control Center" },
]) {
  test(`${title} static build renders in Chromium`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    const response = await page.goto(origin);
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    expect(errors).toEqual([]);
  });
}

test("Chromium runs the production generator for every golden vector", async ({
  page,
}) => {
  const vectorUrl = new URL(
    "../../specs/generator-vectors.json",
    import.meta.url,
  );
  const engineDir = new URL(
    "../../packages/game-engine/dist/",
    import.meta.url,
  );
  await page.route("http://127.0.0.1:47131/__engine__/*.js", async (route) => {
    const name = new URL(route.request().url()).pathname.split("/").at(-1);
    if (!name || !/^[a-z]+\.js$/.test(name)) {
      await route.abort();
      return;
    }
    await route.fulfill({
      path: fileURLToPath(new URL(name, engineDir)),
      contentType: "application/javascript",
    });
  });
  const { vectors } = JSON.parse(readFileSync(vectorUrl, "utf8"));

  await page.goto("http://127.0.0.1:47131");
  const generated = await page.evaluate(
    async ({ modulePath, vectors }) => {
      const { generateBoard, gridProfiles } = await import(modulePath);
      const profiles = Object.entries(gridProfiles) as [
        string,
        { columns: number; rows: number },
      ][];
      return vectors.map(({ n, seed }: { n: number; seed: number }) => {
        const grid = profiles.find(
          ([, { columns, rows }]) => columns * rows === n,
        );
        if (!grid) throw new Error(`No profile has ${n} tiles`);
        return generateBoard(grid[0], seed).tiles;
      });
    },
    { modulePath: "/__engine__/index.js", vectors },
  );
  expect(generated).toEqual(
    vectors.map(({ board }: { board: number[] }) => board),
  );
});
