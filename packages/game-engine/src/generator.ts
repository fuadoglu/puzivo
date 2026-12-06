import {
  type Board,
  createBoard,
  type GridId,
  gridProfiles,
  isGridId,
  tileAt,
} from "./board.js";

export const generatorVersion = "xorshift32-fy-v1";
const seedMax = 0xffff_ffff;

function shuffleIndex(next: () => number, size: number): number {
  // Nonzero xorshift32 yields 1..2^32-1. Shift to zero-based before rejection.
  const limit = seedMax - (seedMax % size);
  let sample = next() - 1;
  while (sample >= limit) sample = next() - 1;
  return sample % size;
}

export function generateBoard(
  gridId: GridId,
  seed: number,
  version = generatorVersion,
): Board {
  if (!isGridId(gridId)) throw new RangeError("Unsupported puzzle grid");
  if (version !== generatorVersion)
    throw new RangeError("Unsupported generator version");
  if (!Number.isInteger(seed) || seed < 1 || seed > seedMax)
    throw new RangeError("Expected a nonzero uint32 seed");
  const { columns, rows } = gridProfiles[gridId];
  const tiles = Array.from({ length: columns * rows }, (_, index) => index);
  let state = seed;
  const next = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return state >>> 0;
  };

  for (let index = tiles.length - 1; index > 0; index--) {
    const target = shuffleIndex(next, index + 1);
    const tile = tileAt(tiles, index);
    tiles[index] = tileAt(tiles, target);
    tiles[target] = tile;
  }
  if (tiles.every((tile, cell) => tile === cell)) {
    tiles[0] = 1;
    tiles[1] = 0;
  }
  return createBoard(gridId, tiles);
}
