import {
  applyMove,
  areJoined,
  type Board,
  coordinates,
  generateBoard,
  isSolved,
} from "@puzivo/game-engine";

export const starter = {
  title: "Tipsoo Lake",
  credit: "Photo by the National Park Service",
  description: "Mount Rainier above Tipsoo Lake and a green summer meadow",
  grid: "2x3",
  seed: 42,
} as const;

export type FirstPlay = Readonly<{
  board: Board;
  selected: number | null;
}>;

export function startFirstPlay(): FirstPlay {
  return { board: generateBoard(starter.grid, starter.seed), selected: null };
}

export function swapTiles(
  state: FirstPlay,
  source: number,
  target: number,
): FirstPlay {
  if (isSolved(state.board)) return state;
  const { board, cost } = applyMove(state.board, {
    kind: "swap",
    source,
    target,
  });
  return cost ? { board, selected: null } : state;
}

export function selectTile(state: FirstPlay, cell: number): FirstPlay {
  if (isSolved(state.board) || !coordinates(state.board.grid, cell))
    return state;
  if (state.selected === cell) return { ...state, selected: null };
  if (state.selected === null) return { ...state, selected: cell };
  return swapTiles(state, state.selected, cell);
}

export function boardCellAt(
  x: number,
  y: number,
  width: number,
  height: number,
  columns: number,
  rows: number,
): number | null {
  "worklet";
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    x < 0 ||
    y < 0 ||
    x >= width ||
    y >= height
  )
    return null;
  return (
    Math.floor((y / height) * rows) * columns +
    Math.floor((x / width) * columns)
  );
}

export function describeTiles(board: Board) {
  const { columns, rows } = board.grid;
  return board.tiles.map((piece, cell) => {
    const column = cell % columns;
    const row = Math.floor(cell / columns);
    return {
      cell,
      piece,
      sourceColumn: piece % columns,
      sourceRow: Math.floor(piece / columns),
      label: `Piece ${piece + 1}, row ${row + 1}, column ${column + 1}`,
      seamRight: column < columns - 1 && !areJoined(board, cell, cell + 1),
      seamBottom: row < rows - 1 && !areJoined(board, cell, cell + columns),
    };
  });
}

export { isSolved };
