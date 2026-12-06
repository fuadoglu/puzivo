export const gridProfiles = Object.freeze({
  "2x3": Object.freeze({ columns: 2, rows: 3 }),
  "3x4": Object.freeze({ columns: 3, rows: 4 }),
  "4x6": Object.freeze({ columns: 4, rows: 6 }),
  "5x7": Object.freeze({ columns: 5, rows: 7 }),
  "6x9": Object.freeze({ columns: 6, rows: 9 }),
  "8x12": Object.freeze({ columns: 8, rows: 12 }),
});

export type GridId = keyof typeof gridProfiles;
export type Grid = (typeof gridProfiles)[GridId];
export type Coordinate = Readonly<{ column: number; row: number }>;

const validatedBoard: unique symbol = Symbol("validatedBoard");
export type Board = Readonly<{
  [validatedBoard]: true;
  gridId: GridId;
  grid: Grid;
  tiles: readonly number[];
}>;

export function isGridId(value: unknown): value is GridId {
  return typeof value === "string" && Object.hasOwn(gridProfiles, value);
}

export function cellIndex(
  grid: Grid,
  column: number,
  row: number,
): number | null {
  if (
    !Number.isInteger(column) ||
    !Number.isInteger(row) ||
    column < 0 ||
    row < 0 ||
    column >= grid.columns ||
    row >= grid.rows
  )
    return null;
  return row * grid.columns + column;
}

export function coordinates(grid: Grid, cell: number): Coordinate | null {
  if (!Number.isInteger(cell) || cell < 0 || cell >= grid.columns * grid.rows)
    return null;
  return { column: cell % grid.columns, row: Math.floor(cell / grid.columns) };
}

export function createBoard(gridId: unknown, input: unknown): Board {
  if (!isGridId(gridId)) throw new RangeError("Unsupported puzzle grid");
  const grid = gridProfiles[gridId];
  const size = grid.columns * grid.rows;
  if (!Array.isArray(input) || input.length !== size)
    throw new RangeError("Wrong tile count");

  const seen = new Set<number>();
  const tiles: number[] = [];
  for (const tile of input) {
    if (
      typeof tile !== "number" ||
      !Number.isInteger(tile) ||
      tile < 0 ||
      tile >= size ||
      seen.has(tile)
    ) {
      throw new RangeError("Tiles must form a permutation");
    }
    seen.add(tile);
    tiles.push(tile);
  }
  return Object.freeze({
    [validatedBoard]: true as const,
    gridId,
    grid,
    tiles: Object.freeze(tiles),
  });
}

export function tileAt(tiles: readonly number[], cell: number): number {
  const tile = tiles[cell];
  if (tile === undefined) throw new RangeError("Cell is outside the board");
  return tile;
}

export function isSolved(board: Board): boolean {
  return board.tiles.every((tile, cell) => tile === cell);
}
