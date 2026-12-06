import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { arch, platform, release } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const web = resolve(import.meta.dirname, "../apps/web");
const requireWeb = createRequire(join(web, "package.json"));
const { preview } = await import(pathToFileURL(requireWeb.resolve("vite")));
const viewport = { width: 320, height: 670 };
const samplesPerRate = 12;

function percentiles(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  function at(ratio) {
    return Math.round(sorted[Math.ceil(sorted.length * ratio) - 1]);
  }
  return { p50: at(0.5), p75: at(0.75), p95: at(0.95) };
}

async function measure(browser, origin, rate) {
  const context = await browser.newContext({
    viewport,
    hasTouch: true,
    isMobile: true,
  });
  try {
    const page = await context.newPage();
    const emulation = await context.newCDPSession(page);
    await emulation.send("Emulation.setCPUThrottlingRate", { rate });
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    const tile = page.locator('button[data-cell="0"][aria-disabled="false"]');
    await tile.waitFor();
    const onlineBoard = await page.evaluate(() => performance.now());
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    const offlineCache = await page.evaluate(() => performance.now());

    await context.setOffline(true);
    const response = await page.reload({ waitUntil: "domcontentloaded" });
    assert.ok(response?.fromServiceWorker(), "offline reload missed the cache");
    await tile.waitFor();
    const offlineBoard = await page.evaluate(() => performance.now());
    return { onlineBoard, offlineCache, offlineBoard };
  } finally {
    await context.close();
  }
}

function cacheFootprint() {
  const directory = join(web, "dist");
  const prefix = "const BUILD_FILES = ";
  const line = readFileSync(join(directory, "sw.js"), "utf8")
    .split("\n")
    .find((entry) => entry.startsWith(prefix));
  assert.ok(line, "build must include a precache manifest");
  const files = JSON.parse(line.slice(prefix.length, -1));
  let bytes = 0;
  for (const [file] of files) bytes += statSync(join(directory, file)).size;
  return { files: files.length, bytes };
}

const precache = cacheFootprint();
const server = await preview({
  root: web,
  preview: { host: "127.0.0.1", port: 0, strictPort: true },
});
try {
  const address = server.httpServer.address();
  assert.ok(address && typeof address === "object");
  const origin = `http://127.0.0.1:${address.port}`;
  const browser = await chromium.launch();
  try {
    const results = [];
    for (const rate of [1, 4]) {
      const samples = [];
      for (let i = 0; i < samplesPerRate; i++) {
        samples.push(await measure(browser, origin, rate));
      }
      results.push({
        cpuThrottle: rate,
        sampleCount: samples.length,
        firstPlayableTileMs: percentiles(samples.map((row) => row.onlineBoard)),
        cacheReadyMs: percentiles(samples.map((row) => row.offlineCache)),
        offlinePlayableTileMs: percentiles(samples.map((row) => row.offlineBoard)),
      });
    }
    console.log(JSON.stringify({
      browser: `Chromium ${browser.version()}`,
      environment: `${platform()} ${release()} ${arch()}`,
      viewport,
      connection: "loopback",
      precache,
      results,
    }, null, 2));
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
