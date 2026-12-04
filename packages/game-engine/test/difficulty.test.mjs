import assert from "node:assert/strict";
import test from "node:test";
import { selectPuzzleGrid } from "../dist/index.js";

const solved = {
  status: "solved",
  grid: "3x4",
  elapsedMs: 7000,
  assists: 0,
  transpositionCost: 10,
  minimumTranspositions: 8,
};
const abandoned = { status: "abandoned", grid: "3x4" };
const relax = {
  mode: "relax",
  currentGrid: "3x4",
  eligibleGrids: ["5x7", "2x3", "3x4"],
  calibration: [{ grid: "3x4", fastMs: 8000, slowMs: 16000 }],
  completedTutorial: true,
  wave: [solved, solved, solved],
};

test("Relax advances or eases only at calibrated wave boundaries and respects image eligibility", () => {
  assert.equal(selectPuzzleGrid(relax), "5x7");
  assert.equal(
    selectPuzzleGrid({ ...relax, wave: [abandoned, solved, abandoned] }),
    "2x3",
  );
  assert.equal(selectPuzzleGrid({ ...relax, wave: [solved, solved] }), "3x4");
  assert.equal(selectPuzzleGrid({ ...relax, completedTutorial: false }), "3x4");
  assert.equal(selectPuzzleGrid({ ...relax, calibration: [] }), "3x4");
  assert.equal(
    selectPuzzleGrid({ ...relax, eligibleGrids: ["2x3", "3x4"] }),
    "3x4",
  );
  assert.equal(
    selectPuzzleGrid({ ...relax, eligibleGrids: ["2x3", "6x9"] }),
    "2x3",
  );
  assert.equal(
    selectPuzzleGrid({
      ...relax,
      wave: [solved, { ...solved, grid: "2x3" }, solved],
    }),
    "3x4",
  );
});

test("assisted or slow outcomes ease difficulty; inefficient fast solves do not promote", () => {
  const assisted = { ...solved, assists: 1 };
  const slow = { ...solved, elapsedMs: 16000 };
  const inefficient = { ...solved, transpositionCost: 17 };
  assert.equal(
    selectPuzzleGrid({ ...relax, wave: [solved, assisted, slow] }),
    "2x3",
  );
  assert.equal(
    selectPuzzleGrid({ ...relax, wave: [solved, solved, inefficient] }),
    "3x4",
  );
});

test("ranked configurations stay frozen regardless of Relax history", () => {
  assert.equal(
    selectPuzzleGrid({ ...relax, mode: "ranked", frozenGrid: "4x6" }),
    "4x6",
  );
  assert.throws(
    () => selectPuzzleGrid({ ...relax, eligibleGrids: [] }),
    RangeError,
  );
  assert.throws(
    () => selectPuzzleGrid({ ...relax, wave: [...relax.wave, solved] }),
    RangeError,
  );
  assert.throws(
    () =>
      selectPuzzleGrid({
        ...relax,
        calibration: [{ grid: "3x4", fastMs: 10, slowMs: 5 }],
      }),
    RangeError,
  );
  assert.throws(
    () =>
      selectPuzzleGrid({
        ...relax,
        wave: [solved, solved, { ...solved, transpositionCost: 2 }],
      }),
    RangeError,
  );
});
