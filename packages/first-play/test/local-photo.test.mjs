import assert from "node:assert/strict";
import { test } from "node:test";
import { isSolved, selectTile, swapTiles } from "../dist/index.js";
import {
  canDecodePhoto,
  localPhotoGrids,
  photoCrop,
  startLocalPhoto,
} from "../dist/local-photo.js";
import { createPuzzleSession } from "../dist/session.js";

test("local portrait crops fit the decoded photo and preserve the selected grid", () => {
  for (const width of [96, 640, 1920, 4000]) {
    for (const height of [144, 720, 2560, 5000]) {
      for (const grid of localPhotoGrids) {
        const { board } = startLocalPhoto(grid, 17);
        for (const position of [0, 20, 50, 100]) {
          const crop = photoCrop({ width, height }, grid, position);
          if (!crop) {
            assert.ok(
              width < 48 * board.grid.columns || height < 48 * board.grid.rows,
            );
            continue;
          }
          assert.equal(
            crop.width * board.grid.rows,
            crop.height * board.grid.columns,
          );
          assert.ok(crop.x >= 0 && crop.y >= 0);
          assert.ok(
            crop.x + crop.width <= width && crop.y + crop.height <= height,
          );
        }
      }
    }
  }
  assert.deepEqual(photoCrop({ width: 400, height: 300 }, "2x3", 100), {
    x: 200,
    y: 0,
    width: 200,
    height: 300,
  });
  assert.equal(photoCrop({ width: 100, height: 100 }, "2x3", 0), null);
  assert.equal(canDecodePhoto({ width: 6000, height: 6000 }), false);
  assert.equal(canDecodePhoto({ width: Infinity, height: 900 }), false);
});

test("a memory-only local puzzle uses the deterministic swap rules without loading a store", async () => {
  const initial = startLocalPhoto("2x3", 42);
  const current = createPuzzleSession(initial);
  await current.load();
  assert.equal(current.getSnapshot().phase, "ready");

  await current.change((game) => selectTile(game, 1));
  await current.change((game) => selectTile(game, 2));
  await current.change((game) => swapTiles(game, 2, 4));
  await current.change((game) => swapTiles(game, 3, 4));
  assert.ok(isSolved(current.getSnapshot().game.board));
  assert.ok(!isSolved(initial.board));
});
