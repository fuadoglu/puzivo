import { generateBoard, gridProfiles } from "@puzivo/game-engine";
import type { FirstPlay } from "./index.js";

export const localPhotoGrids = ["2x3", "3x4", "4x6"] as const;
export type LocalPhotoGrid = (typeof localPhotoGrids)[number];
export type PhotoDimensions = Readonly<{ width: number; height: number }>;

export function localPhotoGridSize(grid: LocalPhotoGrid) {
  return gridProfiles[grid];
}

export const maxPhotoBytes = 10 * 1024 * 1024;
const maxPhotoPixels = 24_000_000;
const maxSide = 8192;

export function canDecodePhoto({ width, height }: PhotoDimensions) {
  return (
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    width > 0 &&
    height > 0 &&
    width <= maxSide &&
    height <= maxSide &&
    width * height <= maxPhotoPixels
  );
}

export function photoCrop(
  image: PhotoDimensions,
  grid: LocalPhotoGrid,
  position: number,
) {
  const { columns, rows } = gridProfiles[grid];
  if (!canDecodePhoto(image) || !Number.isFinite(position)) return null;
  const side = Math.floor(Math.min(image.width / columns, image.height / rows));
  if (side < 48) return null;
  const width = columns * side;
  const height = rows * side;
  const anchor = Math.min(100, Math.max(0, position)) / 100;
  return {
    x: Math.round((image.width - width) * anchor),
    y: Math.round((image.height - height) * anchor),
    width,
    height,
  };
}

export function startLocalPhoto(grid: LocalPhotoGrid, seed: number): FirstPlay {
  return { board: generateBoard(grid, seed), selected: null };
}
