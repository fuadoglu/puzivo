import { expect, test, type Page } from "@playwright/test";

const origin = "http://127.0.0.1:47131";
const initial = ["0", "3", "1", "4", "2", "5"];
const solution = [
  [1, 2],
  [2, 4],
  [3, 4],
] as const;
const piece = (page: Page, cell: number) =>
  page.locator(`button[data-cell="${cell}"]`);

async function boardPieces(page: Page) {
  return page
    .locator("button[data-cell]")
    .evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-piece")),
    );
}

test("touch first play reopens offline and solves the bundled portrait photo", async ({
  browser,
}) => {
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 320, height: 640 },
  });
  try {
    const first = await context.newPage();
    const external: string[] = [];
    context.on("request", (request) => {
      if (new URL(request.url()).origin !== origin)
        external.push(request.url());
    });
    await first.goto(origin);
    await expect(
      first.getByRole("region", { name: "Photo puzzle" }).getByRole("button"),
    ).toHaveCount(6);
    await first.waitForFunction(
      () => navigator.serviceWorker.controller !== null,
    );
    await first.close();

    await context.setOffline(true);
    const page = await context.newPage();
    const response = await page.goto(origin);
    expect(response?.fromServiceWorker()).toBe(true);
    await expect(
      page.getByRole("heading", { name: "Tipsoo Lake" }),
    ).toBeVisible();
    expect(await boardPieces(page)).toEqual(initial);
    const rect = await page
      .getByRole("region", { name: "Photo puzzle" })
      .boundingBox();
    expect(rect).not.toBeNull();
    if (!rect) throw new Error("Missing board");
    expect(rect.height / rect.width).toBeCloseTo(1.5, 2);
    expect(rect.width).toBeLessThanOrEqual(320);
    expect(rect.width / 2).toBeGreaterThanOrEqual(48);

    await page.getByRole("button", { name: "Preview" }).tap();
    const image = page.getByRole("img", { name: /Mount Rainier/ });
    await expect(image).toBeVisible();
    expect(
      await image.evaluate((element: HTMLImageElement) => element.naturalWidth),
    ).toBe(960);
    await page.getByRole("button", { name: "Back to puzzle" }).tap();
    expect(await boardPieces(page)).toEqual(initial);

    for (const [source, target] of solution) {
      await piece(page, source).tap();
      await piece(page, target).tap();
    }
    await expect(page.getByRole("status")).toHaveText("Puzzle complete");
    await expect(image).toBeVisible();
    expect(
      await image.evaluate(
        (element: HTMLImageElement) => element.naturalHeight,
      ),
    ).toBe(1440);
    await page.getByRole("button", { name: "Play again" }).tap();
    expect(await boardPieces(page)).toEqual(initial);
    expect(external).toEqual([]);
  } finally {
    await context.close();
  }
});

test("drag outside cancels, a valid drag swaps once, and keyboard moves can finish", async ({
  page,
}) => {
  await page.goto(origin);
  const from = await piece(page, 1).boundingBox();
  const to = await piece(page, 2).boundingBox();
  if (!from || !to) throw new Error("Missing piece bounds");

  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(2, 2, { steps: 8 });
  await page.mouse.up();
  expect(await boardPieces(page)).toEqual(initial);

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 8,
  });
  await page.mouse.up();
  expect(await boardPieces(page)).toEqual(["0", "1", "3", "4", "2", "5"]);

  for (const [source, target] of solution.slice(1)) {
    await piece(page, source).press("Enter");
    await piece(page, target).press("Space");
  }
  await expect(page.getByRole("status")).toHaveText("Puzzle complete");
  await expect(page.getByRole("button", { name: "Play again" })).toBeFocused();
});
