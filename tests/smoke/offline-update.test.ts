import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { buildOfflineWorker } from "../../apps/web/offline-manifest.mjs";

const dist = "apps/web/dist";
const worker = readFileSync("apps/web/offline-worker.js", "utf8");
const contentTypes: Record<string, string> = {
  ".css": "text/css",
  ".html": "text/html",
  ".jpg": "image/jpeg",
  ".js": "application/javascript",
  ".webp": "image/webp",
};

function release(title: string) {
  const files = new Map<string, Buffer>();
  for (const name of readdirSync(dist, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!name.isFile() || name.name === "sw.js") continue;
    const path = join(name.parentPath, name.name);
    files.set(path.slice(dist.length + 1), readFileSync(path));
  }
  const html = readFileSync(join(dist, "index.html"), "utf8").replace(
    "<title>PUZIVO</title>",
    `<title>${title}</title>`,
  );
  files.set("index.html", Buffer.from(html));
  const bundle = Object.fromEntries(
    [...files].map(([path, source]) => [path, { type: "asset", source }]),
  );
  files.set("sw.js", Buffer.from(buildOfflineWorker(bundle, worker)));
  return files;
}

async function checkUpdate(page: Page) {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    const terminal = new Promise<ServiceWorkerState>((resolve, reject) => {
      registration.addEventListener(
        "updatefound",
        () => {
          const worker = registration.installing;
          if (!worker) {
            reject(new Error("No installing worker"));
            return;
          }
          const finish = () => {
            if (worker.state === "installed" || worker.state === "redundant")
              resolve(worker.state);
          };
          worker.addEventListener("statechange", finish);
          finish();
        },
        { once: true },
      );
    });
    await registration.update();
    return terminal;
  });
}

test("a mismatched deployment preserves offline play and a valid update prunes only retired starter files", async ({
  context,
  page,
}) => {
  const oldRelease = release("PUZIVO one");
  const newRelease = release("PUZIVO two");
  let served = oldRelease;
  const server = createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
    const key = path === "/" ? "index.html" : path.slice(1);
    const body = served.get(key);
    response.setHeader("cache-control", "no-store");
    response.setHeader(
      "content-type",
      contentTypes[extname(key)] ?? "application/octet-stream",
    );
    response.writeHead(body ? 200 : 404).end(body);
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Missing preview address");
  const origin = `http://127.0.0.1:${address.port}/`;
  const heading = (current: Page) =>
    current.getByRole("heading", { name: "Tipsoo Lake" });
  const piece = (current: Page, index: number) =>
    current.locator(`[data-cell="${index}"]`);
  const cacheNames = (current: Page) => current.evaluate(() => caches.keys());

  try {
    await page.goto(origin);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await expect(heading(page)).toBeVisible();
    await piece(page, 1).click();
    await piece(page, 2).click();
    await expect(piece(page, 1)).toHaveAttribute("data-piece", "1");
    const [activeCache] = await cacheNames(page);
    expect(activeCache).toMatch(/^puzivo-static:/);
    await page.evaluate(async () => {
      await caches.open("other-application");
    });

    // The new worker arrives before its HTML during a partial deployment.
    served = new Map(newRelease);
    const oldHtml = oldRelease.get("index.html");
    if (!oldHtml) throw new Error("Missing older HTML");
    served.set("index.html", oldHtml);
    expect(await checkUpdate(page)).toBe("redundant");
    expect(await cacheNames(page)).toEqual([activeCache, "other-application"]);

    await context.setOffline(true);
    await page.reload();
    await expect(page).toHaveTitle("PUZIVO one");
    await expect(piece(page, 1)).toHaveAttribute("data-piece", "1");
    await context.setOffline(false);

    served = newRelease;
    expect(await checkUpdate(page)).toBe("installed");
    await page.reload();
    await expect(page).toHaveTitle("PUZIVO one");

    // A partial rollback must keep the original cache while it serves this tab.
    served = new Map(newRelease);
    const oldWorker = oldRelease.get("sw.js");
    if (!oldWorker) throw new Error("Missing older worker");
    served.set("sw.js", oldWorker);
    expect(await checkUpdate(page)).toBe("redundant");
    expect(await cacheNames(page)).toContain(activeCache);
    await context.setOffline(true);
    await page.reload();
    await expect(page).toHaveTitle("PUZIVO one");
    await expect(piece(page, 1)).toHaveAttribute("data-piece", "1");
    await context.setOffline(false);
    served = newRelease;
    await page.close();

    const reopened = await context.newPage();
    await reopened.goto(origin);
    await expect(reopened).toHaveTitle("PUZIVO two");
    await expect.poll(() => cacheNames(reopened)).toHaveLength(2);
    expect(await cacheNames(reopened)).toContain("other-application");
    expect(await cacheNames(reopened)).not.toContain(activeCache);
    expect(
      await reopened.evaluate(async () => {
        const current = (await caches.keys()).find((name) =>
          name.startsWith("puzivo-static:"),
        );
        return current && caches.delete(current);
      }),
    ).toBe(true);
    await reopened.reload();
    await expect(reopened).toHaveTitle("PUZIVO two");
    await expect.poll(() => cacheNames(reopened)).toHaveLength(2);
    await context.setOffline(true);
    await reopened.reload();
    await expect(reopened).toHaveTitle("PUZIVO two");
    await expect(heading(reopened)).toBeVisible();
    await expect(piece(reopened, 1)).toHaveAttribute("data-piece", "1");
    await reopened.getByRole("button", { name: "Preview" }).click();
    await expect
      .poll(() =>
        reopened
          .getByRole("img", { name: /Mount Rainier/ })
          .evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBe(960);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
