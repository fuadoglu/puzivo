import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  adjacencyProgress,
  applyMove,
  areJoined,
  cellIndex,
  constructiveSolution,
  coordinates,
  createBoard,
  generateBoard,
  gridProfiles,
  isGridId,
  isSolved,
  joinedSeams,
  previewMove,
  validateReplay,
} from "../dist/index.js";

const { vectors } = JSON.parse(
  readFileSync(
    new URL("../../../specs/generator-vectors.json", import.meta.url),
  ),
);
const profiles = Object.entries(gridProfiles);

test("all portrait profiles use reversible row-major cell coordinates", () => {
  for (const [gridId, grid] of profiles) {
    assert.equal(isGridId(gridId), true);
    assert.ok(grid.rows > grid.columns);
    for (let cell = 0; cell < grid.columns * grid.rows; cell++) {
      const point = coordinates(grid, cell);
      assert.deepEqual(point, {
        column: cell % grid.columns,
        row: Math.floor(cell / grid.columns),
      });
      assert.equal(cellIndex(grid, point.column, point.row), cell);
    }
    assert.equal(cellIndex(grid, grid.columns, 0), null);
    assert.equal(cellIndex(grid, 0, grid.rows), null);
    assert.equal(cellIndex(grid, -1, 0), null);
    assert.equal(coordinates(grid, -1), null);
    assert.equal(coordinates(grid, 0.1), null);
    assert.equal(coordinates(grid, grid.columns * grid.rows), null);
  }
  for (const gridId of ["3x2", "4x5", "__proto__", "constructor", null]) {
    assert.equal(isGridId(gridId), false);
    assert.throws(() => createBoard(gridId, []), RangeError);
  }
});

test("board construction snapshots validated permutations", () => {
  const input = [0, 1, 2, 3, 4, 5];
  const board = createBoard("2x3", input);
  input[0] = 5;
  assert.deepEqual(board.tiles, [0, 1, 2, 3, 4, 5]);
  assert.throws(() => {
    board.tiles[0] = 5;
  }, TypeError);
  for (const invalid of [
    [0, 1, 2, 2, 4, 5],
    [0, 1, 2, 3, 4],
    [0, 1, 2, 3, 4, 6],
    Array(6),
  ]) {
    assert.throws(() => createBoard("2x3", invalid), RangeError);
  }
});

test("visual connection checks orthogonal displacement; connected tiles remain movable", () => {
  const solved = createBoard("2x3", [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(adjacencyProgress(solved), { joined: 7, total: 7 });
  assert.equal(areJoined(solved, 1, 2), false);
  assert.equal(areJoined(solved, 0, 3), false);
  assert.equal(areJoined(solved, -1, 0), false);
  assert.equal(areJoined(solved, 0, Infinity), false);
  assert.deepEqual(joinedSeams(solved), [
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 3],
    [2, 4],
    [3, 5],
    [4, 5],
  ]);
  const move = { kind: "swap", source: 0, target: 1 };
  const changed = applyMove(solved, move).board;
  assert.equal(areJoined(changed, 0, 1), false);
  assert.deepEqual(applyMove(changed, move).board, solved);
});

test("group translation is atomic, with exact cost and invalid moves leaving the input untouched", () => {
  const board = createBoard("2x3", [0, 1, 4, 5, 2, 3]);
  const legal = { kind: "group", source: 0, target: 4 };
  assert.deepEqual(previewMove(board, legal), [
    [0, 4],
    [1, 5],
  ]);
  const result = applyMove(board, legal);
  assert.equal(result.cost, 2);
  assert.deepEqual(result.board.tiles, [2, 3, 4, 5, 0, 1]);
  assert.deepEqual(board.tiles, [0, 1, 4, 5, 2, 3]);
  for (const move of [
    { kind: "group", source: 0, target: 1 },
    { kind: "group", source: 0, target: 5 },
    { kind: "swap", source: 0, target: 0 },
    { kind: "swap", source: -1, target: 0 },
    { kind: "swap", source: 0, target: 6 },
  ]) {
    assert.equal(previewMove(board, move), null);
    assert.equal(applyMove(board, move).board, board);
    assert.equal(applyMove(board, move).cost, 0);
  }
});

test("production generator matches Node golden vectors and rejects invalid seeds", () => {
  for (const { n, seed, board } of vectors) {
    const profile = profiles.find(([, grid]) => grid.columns * grid.rows === n);
    assert.ok(profile);
    assert.deepEqual(generateBoard(profile[0], seed).tiles, board);
  }
  for (const seed of [0, -1, 0x1_0000_0000, 1.1, Infinity, NaN, "1"]) {
    assert.throws(() => generateBoard("2x3", seed), RangeError);
  }
  assert.throws(() => generateBoard("2x3", 1, "future"), RangeError);
});

test("100,000 seeded boards conserve permutations and have constructive single-swap solutions", () => {
  for (let seed = 1; seed <= 100_000; seed++) {
    const [gridId, { columns, rows }] = profiles[seed % profiles.length];
    const initial = generateBoard(gridId, seed);
    const size = columns * rows;
    assert.equal(initial.tiles.length, size);
    assert.equal(new Set(initial.tiles).size, size);
    assert.equal(isSolved(initial), false);
    const moves = constructiveSolution(initial);
    assert.ok(moves.length > 0 && moves.length < size);
    let board = initial;
    for (const move of moves) {
      const next = applyMove(board, move);
      assert.equal(next.cost, 1);
      board = next.board;
    }
    assert.equal(isSolved(board), true);

    const group = applyMove(initial, {
      kind: "group",
      source: seed % size,
      target: (seed * 13 + 3) % size,
    });
    assert.equal(new Set(group.board.tiles).size, size);
    assert.equal(
      group.board.tiles.filter((tile, i) => initial.tiles[i] !== tile).length,
      group.cost * 2,
    );
  }
});

test("replay rejects malformed, stale, out-of-time, illegal and post-completion moves", () => {
  const initial = createBoard("2x3", [0, 1, 4, 5, 2, 3]);
  const limits = { groupEnabled: true, maxElapsedMs: 5000 };
  const winning = { kind: "group", source: 2, target: 4, elapsedMs: 500 };
  const verify = (moves, opts = limits) =>
    validateReplay(initial, "replay-v1", moves, opts);
  assert.deepEqual(verify([winning]), {
    ok: true,
    finishOffsetMs: 500,
    transpositionCost: 2,
  });
  assert.deepEqual(validateReplay(initial, "future", [winning], limits), {
    ok: false,
    reason: "wrong-version",
  });
  assert.deepEqual(verify([winning], { ...limits, groupEnabled: false }), {
    ok: false,
    reason: "illegal-move",
  });
  assert.deepEqual(verify([winning, winning]), {
    ok: false,
    reason: "after-completion",
  });
  assert.deepEqual(verify([{ ...winning, elapsedMs: 5001 }]), {
    ok: false,
    reason: "invalid-timing",
  });
  assert.deepEqual(verify([{ ...winning, target: 99 }]), {
    ok: false,
    reason: "illegal-move",
  });
  assert.deepEqual(verify([{ ...winning, elapsedMs: "500" }]), {
    ok: false,
    reason: "invalid-moves",
  });
  assert.deepEqual(verify(Array(2001).fill(winning)), {
    ok: false,
    reason: "invalid-moves",
  });
  const first = { kind: "swap", source: 2, target: 4, elapsedMs: 500 };
  assert.deepEqual(verify([first]), { ok: false, reason: "unfinished" });
  assert.deepEqual(
    verify([first, { kind: "swap", source: 3, target: 5, elapsedMs: 499 }]),
    {
      ok: false,
      reason: "invalid-timing",
    },
  );
});
