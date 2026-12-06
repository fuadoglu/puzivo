import { expect, test, type Page } from "@playwright/test";

const origin = "http://127.0.0.1:47131";
const cell = (page: Page, position: number) =>
  page.locator(`[data-cell="${position}"]`);

async function syntheticPhoto(page: Page, type = "image/png", height = 240) {
  const data = await page.evaluate(
    ({ format, imageHeight }) => {
      const canvas = document.createElement("canvas");
      canvas.width = 360;
      canvas.height = imageHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Cannot create a synthetic photo");
      context.fillStyle = "#b21c34";
      context.fillRect(0, 0, 180, imageHeight);
      context.fillStyle = "#119048";
      context.fillRect(180, 0, 180, imageHeight);
      return canvas.toDataURL(format).split(",")[1] ?? "";
    },
    { format: type, imageHeight: height },
  );
  return Buffer.from(data, "base64");
}

test("a local photo can be cropped and solved with zero network requests while the starter is preserved", async ({
  context,
  page,
}) => {
  await page.goto(origin);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  await cell(page, 1).click();
  await cell(page, 2).click();
  await expect(cell(page, 1)).toHaveAttribute("data-piece", "1");
  const fixture = await syntheticPhoto(page);

  const starterImage = await cell(page, 0).evaluate((button) => {
    const css = getComputedStyle(button).backgroundImage;
    return css.slice(5, -2);
  });
  const remote: { method: string; url: string; body: string | null }[] = [];
  context.on("request", (request) => {
    if (/^https?:/.test(request.url()))
      remote.push({
        method: request.method(),
        url: request.url(),
        body: request.postData(),
      });
  });
  await page.getByRole("button", { name: "Play your own photo" }).click();
  const input = page.getByLabel("Choose a JPEG or PNG photo");
  await input.setInputFiles({
    name: "synthetic.png",
    mimeType: "image/png",
    buffer: fixture,
  });
  const preview = page.getByRole("img", { name: "Cropped photo preview" });
  await expect(preview).toBeVisible();
  await page.getByLabel("Difficulty").selectOption("3x4");
  await expect(preview).toHaveAttribute("height", "240");
  await page.getByLabel("Difficulty").selectOption("2x3");
  await page.getByRole("slider", { name: "Crop position" }).press("End");
  await expect
    .poll(() =>
      preview.evaluate((node: HTMLCanvasElement) => {
        const pixel = node.getContext("2d")?.getImageData(0, 0, 1, 1).data;
        return pixel && Array.from(pixel);
      }),
    )
    .toEqual([17, 144, 72, 255]);

  await page.getByRole("button", { name: "Play photo" }).click();
  await expect(page.getByRole("heading", { name: "My photo" })).toBeVisible();
  let permutation = await page
    .locator("[data-cell]")
    .evaluateAll((pieces) =>
      pieces.map((piece) => Number(piece.getAttribute("data-piece"))),
    );
  expect(permutation).toHaveLength(6);
  for (let at = 0; at < permutation.length; at++) {
    const target = permutation.indexOf(at);
    if (target === at) continue;
    await cell(page, at).click();
    await cell(page, target).click();
    permutation = permutation.map((value, index) =>
      index === at ? at : index === target ? (permutation[at] ?? -1) : value,
    );
  }
  await expect(page.getByText("Puzzle complete")).toBeVisible();
  const completed = page.getByRole("img", { name: "Your local photo" });
  await expect(completed).toHaveAttribute("src", /^blob:/);
  const photoUrl = await completed.getAttribute("src");
  expect(remote).toEqual([]);
  await page.getByRole("button", { name: "Back to Tipsoo Lake" }).click();
  await expect(cell(page, 1)).toHaveAttribute("data-piece", "1");
  await expect
    .poll(() =>
      page.evaluate(async (url) => {
        if (!url) return false;
        try {
          await fetch(url);
          return false;
        } catch {
          return true;
        }
      }, photoUrl),
    )
    .toBe(true);
  expect(
    remote.every(
      ({ method, url, body }) =>
        method === "GET" && url === starterImage && body === null,
    ),
  ).toBe(true);
  remote.length = 0;

  await context.setOffline(true);
  await page.getByRole("button", { name: "Play your own photo" }).click();
  await input.setInputFiles({
    name: "offline.png",
    mimeType: "image/png",
    buffer: fixture,
  });
  await page.getByRole("button", { name: "Play photo" }).click();
  await expect(page.getByRole("heading", { name: "My photo" })).toBeVisible();
  await expect(cell(page, 0)).toBeVisible();
  expect(remote).toEqual([]);
});

test("local photo setup rejects an oversized dimension before decoding", async ({
  page,
}) => {
  await page.goto(origin);
  const highResolution = await syntheticPhoto(page);
  highResolution.writeUInt32BE(100_000, 16);
  await page.getByRole("button", { name: "Play your own photo" }).click();
  await page.getByLabel("Choose a JPEG or PNG photo").setInputFiles({
    name: "invalid.png",
    mimeType: "image/png",
    buffer: highResolution,
  });
  await expect(page.getByRole("alert")).toHaveText(
    "Choose a valid JPEG or PNG photo up to 24 megapixels.",
  );
  await expect(page.getByRole("button", { name: "Play photo" })).toHaveCount(0);
  await page.getByRole("button", { name: "Back to Tipsoo Lake" }).click();
  await expect(
    page.getByRole("heading", { name: "Tipsoo Lake" }),
  ).toBeVisible();
});

test("a JPEG can create a 24-piece board with square tiles", async ({
  page,
}) => {
  await page.goto(origin);
  const fixture = await syntheticPhoto(page, "image/jpeg", 360);
  await page.getByRole("button", { name: "Play your own photo" }).click();
  await page.getByLabel("Choose a JPEG or PNG photo").setInputFiles({
    name: "synthetic.jpg",
    mimeType: "image/jpeg",
    buffer: fixture,
  });
  await page.getByLabel("Difficulty").selectOption("4x6");
  await page.getByRole("button", { name: "Play photo" }).click();
  await expect(page.locator("[data-cell]")).toHaveCount(24);
  const dimensions = await cell(page, 23).boundingBox();
  expect(dimensions?.width).toBeGreaterThanOrEqual(48);
  expect(dimensions?.width).toBeCloseTo(dimensions?.height ?? 0, 0);
});
