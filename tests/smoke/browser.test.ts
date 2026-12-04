import { expect, test } from "@playwright/test";

for (const { origin, title } of [
  { origin: "http://127.0.0.1:47131", title: "PUZIVO" },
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
