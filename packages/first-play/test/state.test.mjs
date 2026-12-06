import assert from "node:assert/strict";
import test from "node:test";
import {
  boardCellAt,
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

test("every cell uses the same coordinate and outside drops are ignored", () => {
  for (const [columns, rows] of [
    [2, 3],
    [3, 4],
    [4, 6],
    [6, 8],
    [8, 12],
  ]) {
    const width = columns * 53;
    const height = rows * 53;
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const expected = row * columns + column;
        assert.equal(
          boardCellAt(column * 53, row * 53, width, height, columns, rows),
          expected,
        );
        assert.equal(
          boardCellAt(
            column * 53 + 52.9,
            row * 53 + 52.9,
            width,
            height,
            columns,
            rows,
          ),
          expected,
        );
      }
    }
    for (const [x, y] of [
      [-1, 0],
      [0, -1],
      [width, height - 1],
      [width - 1, height],
      [NaN, 0],
    ])
      assert.equal(boardCellAt(x, y, width, height, columns, rows), null);
  }
});
