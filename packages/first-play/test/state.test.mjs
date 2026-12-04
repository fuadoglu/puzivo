import assert from "node:assert/strict";
import test from "node:test";
import {
  describeTiles,
  isSolved,
  selectTile,
  startFirstPlay,
  swapTiles,
} from "../dist/index.js";

test("first play uses an unsolved portrait permutation and one selection", () => {
  const game = startFirstPlay();
  assert.deepEqual(game.board.tiles, [0, 3, 1, 4, 2, 5]);
  assert.deepEqual(game.board, startFirstPlay().board);
  assert.equal(isSolved(game.board), false);
  const selected = selectTile(game, 1);
  assert.equal(selected.selected, 1);
  assert.equal(selectTile(selected, 1).selected, null);
  assert.equal(selectTile(game, -1), game);
  assert.equal(swapTiles(selected, 1, 6), selected);
});

test("the same tap and drag moves solve the starter and remove connected seams", () => {
  let tapped = startFirstPlay();
  let dragged = startFirstPlay();
  assert.ok(
    describeTiles(tapped.board).some(
      (tile) => tile.seamRight || tile.seamBottom,
    ),
  );
  for (const [source, target] of [
    [1, 2],
    [2, 4],
    [3, 4],
  ]) {
    tapped = selectTile(selectTile(tapped, source), target);
    dragged = swapTiles(dragged, source, target);
  }
  assert.deepEqual(tapped, dragged);
  assert.ok(isSolved(tapped.board));
  assert.equal(
    describeTiles(tapped.board).some(
      (tile) => tile.seamRight || tile.seamBottom,
    ),
    false,
  );
  assert.equal(selectTile(tapped, 0), tapped);
});
