import {
  type Board,
  cellIndex,
  coordinates,
  createBoard,
  tileAt,
} from "./board.js";

export type Move = Readonly<{
  kind: "swap" | "group";
  source: number;
  target: number;
}>;
type Pair = readonly [source: number, target: number];
export type MoveResult = Readonly<{ board: Board; cost: number }>;

const directions = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

export function areJoined(board: Board, a: number, b: number): boolean {
  const first = coordinates(board.grid, a);
  const second = coordinates(board.grid, b);
  if (!first || !second) return false;
  const dx = second.column - first.column;
  const dy = second.row - first.row;
  if (Math.abs(dx) + Math.abs(dy) !== 1) return false;

  const originalA = tileAt(board.tiles, a);
  const originalB = tileAt(board.tiles, b);
  const columns = board.grid.columns;
  return (
    (originalB % columns) - (originalA % columns) === dx &&
    Math.floor(originalB / columns) - Math.floor(originalA / columns) === dy
  );
}

export function joinedSeams(board: Board): readonly Pair[] {
  const seams: Pair[] = [];
  const { columns, rows } = board.grid;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const current = row * columns + column;
      if (column + 1 < columns && areJoined(board, current, current + 1)) {
        seams.push([current, current + 1]);
      }
      if (row + 1 < rows && areJoined(board, current, current + columns)) {
        seams.push([current, current + columns]);
      }
    }
  }
  return seams;
}

export function adjacencyProgress(
  board: Board,
): Readonly<{ joined: number; total: number }> {
  const { columns, rows } = board.grid;
  return {
    joined: joinedSeams(board).length,
    total: (columns - 1) * rows + (rows - 1) * columns,
  };
}

function component(board: Board, source: number): ReadonlySet<number> {
  const cells = new Set([source]);
  // Set iteration visits new members in insertion order, producing a bounded traversal.
  for (const cell of cells) {
    const point = coordinates(board.grid, cell);
    if (!point) continue;
    for (const [dx, dy] of directions) {
      const next = cellIndex(board.grid, point.column + dx, point.row + dy);
      if (next !== null && !cells.has(next) && areJoined(board, cell, next))
        cells.add(next);
    }
  }
  return cells;
}

export function previewMove(board: Board, move: Move): readonly Pair[] | null {
  const { grid } = board;
  const { source, target } = move;
  const from = coordinates(grid, source);
  const to = coordinates(grid, target);
  if (!from || !to || source === target) return null;
  if (move.kind === "swap") return [[source, target]];
  if (move.kind !== "group") return null;

  const group = component(board, source);
  const pairs: Pair[] = [];
  const dx = to.column - from.column;
  const dy = to.row - from.row;
  for (const cell of group) {
    const origin = coordinates(grid, cell);
    if (!origin) return null;
    const destination = cellIndex(grid, origin.column + dx, origin.row + dy);
    if (destination === null || group.has(destination)) return null;
    pairs.push([cell, destination]);
  }
  return pairs;
}

export function applyMove(board: Board, move: Move): MoveResult {
  const pairs = previewMove(board, move);
  if (!pairs) return { board, cost: 0 };
  const tiles = [...board.tiles];
  for (const [source, target] of pairs) {
    tiles[source] = tileAt(board.tiles, target);
    tiles[target] = tileAt(board.tiles, source);
  }
  return { board: createBoard(board.gridId, tiles), cost: pairs.length };
}

export function constructiveSolution(board: Board): readonly Move[] {
  const tiles = [...board.tiles];
  const positions: number[] = [];
  for (const [cell, tile] of tiles.entries()) positions[tile] = cell;
  const moves: Move[] = [];
  for (const [cell] of tiles.entries()) {
    const target = tileAt(positions, cell);
    if (target === cell) continue;
    const displaced = tileAt(tiles, cell);
    moves.push({ kind: "swap", source: cell, target });
    tiles[cell] = cell;
    tiles[target] = displaced;
    positions[cell] = cell;
    positions[displaced] = target;
  }
  return moves;
}
