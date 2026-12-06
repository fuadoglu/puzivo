import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";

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

test("system appearance changes preserve the board and keep enlarged RTL controls readable offline", async ({
  browser,
}) => {
  const context = await browser.newContext({
    colorScheme: "dark",
    hasTouch: true,
    isMobile: true,
    viewport: { width: 320, height: 670 },
  });
  try {
    const page = await context.newPage();
    await page.goto(origin);
    await page.waitForFunction(
      () => navigator.serviceWorker.controller !== null,
    );
    const root = page.locator("html");
    await expect(root).toHaveCSS("background-color", "rgb(16, 17, 19)");
    await piece(page, 1).tap();
    await expect(piece(page, 1)).toHaveCSS("outline-style", "solid");
    await piece(page, 2).tap();
    await expect(piece(page, 1)).toHaveAttribute("data-piece", "1");
    const saved = await boardPieces(page);
    await context.setOffline(true);
    await page.emulateMedia({ colorScheme: "light" });
    await expect(root).toHaveCSS("background-color", "rgb(245, 245, 239)");
    expect(await boardPieces(page)).toEqual(saved);
    await root.evaluate((html) => {
      html.dir = "rtl";
      html.style.fontSize = "24px";
      for (const element of document.querySelectorAll(
        ".photo-navigation button",
      )) {
        element.textContent =
          "استكشف ألغاز الصور المتاحة حتى عندما يكون جهازك بلا اتصال";
      }
    });
    const controls = page.locator(".photo-navigation button");
    await expect(controls).toHaveCount(2);
    const boxes = await controls.evaluateAll((buttons) =>
      buttons.map((button) => {
        const rect = button.getBoundingClientRect();
        return {
          width: rect.width,
          height: rect.height,
          left: rect.left,
          end: rect.right,
        };
      }),
    );
    for (const box of boxes) {
      expect(box.height).toBeGreaterThanOrEqual(48);
      expect(box.width).toBeGreaterThanOrEqual(48);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.end).toBeLessThanOrEqual(320);
    }
    expect(
      await root.evaluate((html) => html.scrollWidth <= html.clientWidth),
    ).toBe(true);
    await page.reload();
    await expect(root).toHaveCSS("color-scheme", "light");
    await expect.poll(() => boardPieces(page)).toEqual(saved);
  } finally {
    await context.close();
  }
});

for (const mode of ["forced colors", "more contrast"] as const) {
  test(`offline puzzle cues remain distinct with ${mode}`, async ({
    page,
    context,
  }) => {
    await page.goto(origin);
    await page.waitForFunction(
      () => navigator.serviceWorker.controller !== null,
    );
    await context.setOffline(true);

    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({
        colorScheme,
        forcedColors: mode === "forced colors" ? "active" : "none",
        contrast: mode === "more contrast" ? "more" : "no-preference",
      });
      const query =
        mode === "forced colors"
          ? "(forced-colors: active)"
          : "(prefers-contrast: more)";
      expect(
        await page.evaluate((media) => matchMedia(media).matches, query),
      ).toBe(true);
      for (const edge of ["right", "bottom"] as const) {
        const tile = page.locator(`.piece[data-seam-${edge}="true"]`).first();
        const seams = await tile.evaluate((node, side) => {
          const outer = getComputedStyle(node, "::before");
          const inner = getComputedStyle(node, "::after");
          return [outer, inner].map((style) => ({
            width: style.getPropertyValue(`border-${side}-width`),
            color: style.getPropertyValue(`border-${side}-color`),
          }));
        }, edge);
        expect(seams.map((seam) => seam.width)).toEqual(["1px", "1px"]);
        expect(seams[0]?.color).not.toBe(seams[1]?.color);
      }
      await expect(piece(page, 1)).toHaveCSS("background-image", /^url\(/);
      expect(await boardPieces(page)).toEqual(initial);
    }

    const compact = page.getByRole("button", { name: "Compact board" });
    await expect(compact).toHaveCSS("text-decoration-line", "none");
    await compact.press("Space");
    await expect(compact).toHaveAttribute("aria-pressed", "true");
    await expect(compact).toHaveCSS("text-decoration-line", "underline");

    const source = piece(page, 1);
    const destination = piece(page, 2);
    await source.press("Enter");
    await expect(source).toHaveAttribute("aria-pressed", "true");
    await destination.focus();
    await expect(source).toHaveCSS("outline-style", "solid");
    await expect(destination).toHaveCSS("outline-style", "double");
    await expect(destination).toHaveCSS("outline-offset", "-4px");
    await destination.press("Space");
    await expect(source).toHaveAttribute("data-piece", "1");

    const from = await source.boundingBox();
    const to = await destination.boundingBox();
    if (!from || !to) throw new Error("Missing piece bounds");
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
      steps: 8,
    });
    await expect(destination).toHaveAttribute("data-target", "true");
    await expect(destination).toHaveCSS("outline-style", "dashed");
    await page.mouse.up();
    await expect.poll(() => boardPieces(page)).toEqual(initial);
  });
}

for (const direction of ["ltr", "rtl"]) {
  test(`the offline curated puzzle reflows at 200% text in ${direction}`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      hasTouch: true,
      isMobile: true,
      viewport: { width: 320, height: 568 },
    });
    try {
      const page = await context.newPage();
      await page.goto(origin);
      await page.waitForFunction(
        () => navigator.serviceWorker.controller !== null,
      );
      const root = page.locator("html");
      await expect(root).toHaveCSS("font-size", "16px");
      await root.evaluate((element, dir) => {
        element.dir = dir;
        element.style.fontSize = "32px";
      }, direction);
      await context.setOffline(true);

      const catalog = page.getByRole("button", { name: "Offline puzzles" });
      await catalog.tap();
      const title = "Little Hunters Beach Cobblestones";
      await page.getByRole("button", { name: title }).tap();
      const heading = page.getByRole("heading", { name: title });
      await expect(heading).toHaveCSS("font-size", "48px");
      const header = page.locator(".site-header");
      await expect(header.getByText("Relax")).toHaveCSS("font-size", "28px");
      expect(
        await header.evaluate((element) => {
          const bounds = element.getBoundingClientRect();
          return Array.from(element.children).every((child) => {
            const item = child.getBoundingClientRect();
            return item.left >= bounds.left && item.right <= bounds.right;
          });
        }),
      ).toBe(true);
      expect(
        await heading.evaluate((element) => {
          const headingBounds = element.getBoundingClientRect();
          const sectionBounds = element
            .closest("section")
            ?.getBoundingClientRect();
          return (
            sectionBounds &&
            headingBounds.left >= sectionBounds.left &&
            headingBounds.right <= sectionBounds.right
          );
        }),
      ).toBe(true);
      expect(await root.evaluate((element) => element.scrollWidth)).toBe(320);

      const compact = page.getByRole("button", { name: "Compact board" });
      await compact.tap();
      await expect(compact).toHaveAttribute("aria-pressed", "true");
      const [first, second] = await Promise.all([
        piece(page, 0).boundingBox(),
        piece(page, 1).boundingBox(),
      ]);
      if (!first || !second) throw new Error("Missing piece bounds");
      expect(first.x).toBeLessThan(second.x);
      expect(first.width).toBeGreaterThanOrEqual(48);
      expect(await root.evaluate((element) => element.scrollWidth)).toBe(320);
      await piece(page, 0).tap();
      await expect(piece(page, 0)).toHaveAttribute("aria-pressed", "true");
      await page.getByRole("button", { name: "Back to offline puzzles" }).tap();
      await expect(
        page.getByRole("heading", { name: "Offline puzzles" }),
      ).toBeVisible();
    } finally {
      await context.close();
    }
  });
}

test("the approved photo pack opens and resumes a separate puzzle offline", async ({
  context,
  page,
}) => {
  await page.goto(origin);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await piece(page, 1).click();
  await piece(page, 2).click();
  await expect(piece(page, 1)).toHaveAttribute("data-piece", "1");
  const savedStarter = await boardPieces(page);
  await context.setOffline(true);

  await page.getByRole("button", { name: "Offline puzzles" }).click();
  const catalogHeading = page.getByRole("heading", { name: "Offline puzzles" });
  await expect(catalogHeading).toBeInViewport();
  await expect(catalogHeading).toBeFocused();
  const list = page.getByRole("list");
  await expect(list.getByRole("listitem")).toHaveCount(23);
  const canyon = list.getByRole("button", { name: "The Narrows", exact: true });
  await canyon.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      canyon
        .locator("img")
        .evaluate((node: HTMLImageElement) => node.naturalWidth),
    )
    .toBe(270);
  await canyon.click();
  await expect(page).toHaveURL(/\?offline=zion-17$/);
  await expect(
    page.getByRole("heading", { name: "The Narrows" }),
  ).toBeVisible();
  await expect(
    page.getByText("NPS Photo · National Park Service", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const image = page.getByRole("img", {
    name: "Green ferns at the edge of a stream between narrow canyon walls.",
  });
  await expect
    .poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth))
    .toBe(1080);
  await page.getByRole("button", { name: "Back to puzzle" }).click();
  const initialCatalogBoard = await boardPieces(page);
  await piece(page, 0).click();
  await piece(page, 1).click();
  await expect(piece(page, 0)).toHaveAttribute(
    "data-piece",
    initialCatalogBoard[1] ?? "",
  );
  const savedCatalogBoard = await boardPieces(page);
  await page.reload();
  await expect(piece(page, 0)).toHaveAttribute(
    "data-piece",
    savedCatalogBoard[0] ?? "",
  );
  expect(await boardPieces(page)).toEqual(savedCatalogBoard);
  await page.getByRole("button", { name: "Back to offline puzzles" }).click();
  await page.getByRole("button", { name: "Back to Tipsoo Lake" }).click();
  await expect(
    page.getByRole("heading", { name: "Tipsoo Lake" }),
  ).toBeVisible();
  await expect.poll(() => boardPieces(page)).toEqual(savedStarter);
});

test("touch first play reopens offline and solves the bundled portrait photo", async ({
  browser,
}) => {
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    locale: "ar-EG",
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
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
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
    await expect(image).toHaveJSProperty("naturalWidth", 960);
    await page.getByRole("button", { name: "Back to puzzle" }).tap();
    expect(await boardPieces(page)).toEqual(initial);

    for (const [source, target] of solution) {
      await piece(page, source).tap();
      await piece(page, target).tap();
    }
    await expect(page.getByRole("status")).toHaveText("Puzzle complete");
    await expect(image).toBeVisible();
    await expect(image).toHaveJSProperty("naturalHeight", 1440);
    await page.close();
    const reopened = await context.newPage();
    expect((await reopened.goto(origin))?.fromServiceWorker()).toBe(true);
    await expect(
      reopened.getByRole("status").filter({ hasText: /^Puzzle complete$/ }),
    ).toBeVisible();
    const reopenedImage = reopened.getByRole("img", { name: /Mount Rainier/ });
    await expect(reopenedImage).toBeVisible();
    await expect(reopenedImage).toHaveJSProperty("naturalWidth", 960);
    await expect(reopenedImage).toHaveJSProperty("naturalHeight", 1440);
    await reopened.getByRole("button", { name: "Play again" }).tap();
    await expect.poll(() => boardPieces(reopened)).toEqual(initial);
    expect(external).toEqual([]);
  } finally {
    await context.close();
  }
});

test("a fresh browser process restores a saved starter move offline", async ({
  browserName,
  playwright,
}) => {
  const profile = await mkdtemp(join(tmpdir(), "puzivo-starter-relaunch-"));
  const options = {
    hasTouch: true,
    isMobile: true,
    viewport: { width: 320, height: 640 },
  };
  const browserType = playwright[browserName];
  let context: BrowserContext | undefined;
  try {
    context = await browserType.launchPersistentContext(profile, options);
    const original = context.pages()[0] ?? (await context.newPage());
    await original.goto(origin);
    await original.waitForFunction(
      () => navigator.serviceWorker.controller !== null,
    );
    await piece(original, 1).tap();
    await piece(original, 2).tap();
    await expect(piece(original, 1)).toHaveAttribute("data-piece", "1");
    const saved = await boardPieces(original);
    await context.close();
    context = undefined;

    context = await browserType.launchPersistentContext(profile, {
      ...options,
      offline: true,
    });
    const reopened = context.pages()[0] ?? (await context.newPage());
    const response = await reopened.goto(origin);
    expect(response?.fromServiceWorker()).toBe(true);
    expect(await reopened.evaluate(() => navigator.onLine)).toBe(false);
    await expect.poll(() => boardPieces(reopened)).toEqual(saved);
  } finally {
    await context?.close();
    await rm(profile, { recursive: true });
  }
});

test("an offline solve without storage shows the intact image and the progress warning", async ({
  context,
  page,
}) => {
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (name, version) {
      if (name === "puzivo-local-progress") {
        throw new DOMException(
          "Progress storage is unavailable",
          "SecurityError",
        );
      }
      return open.call(this, name, version);
    };
  });
  await page.goto(origin);
  const warning = page.getByText("Progress cannot be saved on this device.", {
    exact: true,
  });
  await expect(warning).toBeVisible();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);

  for (const [source, target] of solution) {
    await piece(page, source).click();
    await piece(page, target).click();
  }
  await expect(
    page.getByRole("img", { name: /Mount Rainier/ }),
  ).toHaveJSProperty("naturalWidth", 960);
  await expect(warning).toBeVisible();
  await expect(page.getByText("Puzzle complete", { exact: true })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Play again" }).click();
  await expect.poll(() => boardPieces(page)).toEqual(initial);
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

  const targetX = to.x + to.width / 2;
  const targetY = to.y + to.height / 2;
  await piece(page, 1).focus();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(targetX, targetY, { steps: 8 });
  await expect(piece(page, 2)).toHaveAttribute("data-target", "true");
  await expect(piece(page, 1)).not.toHaveCSS("translate", "none");
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
  });
  await page.keyboard.press("Escape");
  await expect(piece(page, 2)).toHaveAttribute("data-target", "false");
  await page.mouse.up();
  expect(await boardPieces(page)).toEqual(initial);

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(targetX, targetY, { steps: 8 });
  await page.mouse.up();
  await expect
    .poll(() => boardPieces(page))
    .toEqual(["0", "1", "3", "4", "2", "5"]);

  await piece(page, 2).press("Enter");
  await piece(page, 4).press("Space");
  await expect(piece(page, 2)).toHaveAttribute("data-piece", "2");
  await piece(page, 3).press("Enter");
  await piece(page, 4).press("Space");
  await expect(page.getByRole("status")).toHaveText("Puzzle complete");
  await expect(page.getByRole("button", { name: "Play again" })).toBeFocused();
});

test("a second touch outside the board cancels a drag and preserves the selected tile", async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Uses Chromium's touch input protocol");
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 320, height: 670 },
  });
  try {
    const page = await context.newPage();
    await page.goto(origin);
    await piece(page, 0).tap();
    await expect(piece(page, 0)).toHaveAttribute("aria-pressed", "true");

    const from = await piece(page, 1).boundingBox();
    const to = await piece(page, 2).boundingBox();
    if (!from || !to) throw new Error("Missing piece bounds");
    const start = {
      id: 1,
      x: from.x + from.width / 2,
      y: from.y + from.height / 2,
    };
    const target = { id: 1, x: to.x + to.width / 2, y: to.y + to.height / 2 };
    const outside = { id: 2, x: 2, y: 2 };
    const input = await context.newCDPSession(page);
    await input.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [start],
    });
    await input.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [target],
    });
    await expect(piece(page, 2)).toHaveAttribute("data-target", "true");
    await input.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [target, outside],
    });
    await expect(piece(page, 2)).toHaveAttribute("data-target", "false");
    await input.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    expect(await boardPieces(page)).toEqual(initial);
    await expect(piece(page, 0)).toHaveAttribute("aria-pressed", "true");

    await piece(page, 0).tap();
    await expect(piece(page, 0)).toHaveAttribute("aria-pressed", "false");
  } finally {
    await context.close();
  }
});

test("a touch during a mouse drag cannot replace the active gesture", async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Uses Chromium's touch input protocol");
  const context = await browser.newContext({
    hasTouch: true,
    viewport: { width: 400, height: 680 },
  });
  try {
    const page = await context.newPage();
    await page.goto(origin);
    const selected = piece(page, 0);
    await selected.click();
    await expect(selected).toHaveAttribute("aria-pressed", "true");

    const from = await piece(page, 1).boundingBox();
    const to = await piece(page, 2).boundingBox();
    const touch = await piece(page, 3).boundingBox();
    if (!from || !to || !touch) throw new Error("Missing piece bounds");
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2);
    await expect(piece(page, 2)).toHaveAttribute("data-target", "true");

    const input = await context.newCDPSession(page);
    await input.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [
        { x: touch.x + touch.width / 2, y: touch.y + touch.height / 2 },
      ],
    });
    await expect(piece(page, 2)).toHaveAttribute("data-target", "false");
    await page.mouse.up();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2);
    await expect(piece(page, 2)).toHaveAttribute("data-target", "false");
    await page.mouse.up();
    await input.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(selected).toHaveAttribute("aria-pressed", "true");
    expect(await boardPieces(page)).toEqual(initial);

    await selected.click();
    await expect(selected).toHaveAttribute("aria-pressed", "false");
    expect(await boardPieces(page)).toEqual(initial);
  } finally {
    await context.close();
  }
});

for (const direction of ["ltr", "rtl"]) {
  test(`small-screen hand controls preserve physical placement in ${direction}`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      hasTouch: true,
      isMobile: true,
      viewport: { width: 320, height: 670 },
    });
    try {
      const page = await context.newPage();
      await page.goto(origin);
      const board = page.getByRole("region", { name: "Photo puzzle" });
      await expect(board).toBeVisible();
      await page.locator("html").evaluate((html, value) => {
        html.dir = value;
      }, direction);
      const controls = page.locator(".board-controls");
      const initialPosition = await board.boundingBox();
      if (!initialPosition) throw new Error("Missing board");
      await page.getByRole("button", { name: "Compact board" }).tap();
      const lowerRight = await board.boundingBox();
      const rightControls = await controls.boundingBox();
      if (!lowerRight || !rightControls)
        throw new Error("Missing compact board or controls");
      expect(lowerRight.width).toBeLessThan(initialPosition.width);
      expect(lowerRight.y).toBeGreaterThan(initialPosition.y);
      const leftHand = page.getByRole("button", {
        name: "Left hand",
        exact: true,
      });
      await expect(leftHand).toHaveText("Left hand");
      await leftHand.tap();
      await expect(
        page.getByRole("button", { name: "Right hand", exact: true }),
      ).toHaveText("Right hand");
      const lowerLeft = await board.boundingBox();
      const leftControls = await controls.boundingBox();
      if (!lowerLeft || !leftControls)
        throw new Error("Missing compact board or controls");
      expect(lowerLeft.x).toBeLessThan(lowerRight.x);
      expect(leftControls.x).toBeLessThan(rightControls.x);
      expect(lowerLeft.width / 2).toBeGreaterThanOrEqual(48);
      const [first, second] = await Promise.all([
        piece(page, 0).boundingBox(),
        piece(page, 1).boundingBox(),
      ]);
      if (!first || !second) throw new Error("Missing tile");
      expect(first.x).toBeLessThan(second.x);
      expect(await boardPieces(page)).toEqual(initial);
      await piece(page, 1).tap();
      await piece(page, 2).tap();
      await expect
        .poll(() => boardPieces(page))
        .toEqual(["0", "1", "3", "4", "2", "5"]);
    } finally {
      await context.close();
    }
  });
}

test("an unreleased stored locale stays inactive on an offline reload", async ({
  browser,
}) => {
  const context = await browser.newContext({ locale: "tr-TR" });
  try {
    const page = await context.newPage();
    await page.goto(origin);
    await page.evaluate(async () => {
      localStorage.setItem("puzivo.player.locale.v1", "az");
      await navigator.serviceWorker.ready;
    });
    await page.waitForFunction(
      () => navigator.serviceWorker.controller !== null,
    );
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.getByRole("button", { name: "Preview" })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Language" })).toHaveCount(
      0,
    );
  } finally {
    await context.close();
  }
});

test("reloading after an interrupted IndexedDB write restores only the committed move", async ({
  context,
  page,
}) => {
  await page.goto(origin);
  await piece(page, 1).click();
  await piece(page, 2).click();
  await expect(piece(page, 2)).toHaveAttribute("data-piece", "3");

  await page.evaluate(() => {
    const write = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const request = write.apply(this, args);
      request.addEventListener("success", () => {
        console.info("uncommitted-progress-write");
        // Keep the write callback running so the browser has not committed it.
        const deadline = performance.now() + 5000;
        while (performance.now() < deadline) {
          // The test crashes this renderer after observing the log.
        }
      });
      return request;
    };
  });
  const renderer = await context.newCDPSession(page);
  await piece(page, 2).click();
  const uncommitted = page.waitForEvent(
    "console",
    (event) => event.text() === "uncommitted-progress-write",
  );
  await piece(page, 4).click();
  await uncommitted;
  const crashed = page.waitForEvent("crash");
  const crashCommand = renderer.send("Page.crash").catch(() => {});
  await crashed;
  await page.close();
  await crashCommand;

  const recovered = await context.newPage();
  await recovered.goto(origin);
  await expect(piece(recovered, 2)).toHaveAttribute("data-piece", "3");
  await expect(piece(recovered, 4)).toHaveAttribute("data-piece", "2");
  await piece(recovered, 2).click();
  await piece(recovered, 4).click();
  await expect(piece(recovered, 2)).toHaveAttribute("data-piece", "2");
  await expect(piece(recovered, 4)).toHaveAttribute("data-piece", "3");
});
