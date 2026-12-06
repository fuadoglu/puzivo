import {
  constructiveSolution,
  generateBoard,
  generatorVersion,
  gridProfiles,
  isGridId,
  replayVersion,
} from "@puzivo/game-engine";
import { sha256 } from "./intake.js";

export const masterWidth = 1080;
export const masterHeight = 1620;
export const profileVersion = "curated-v1";
const samplesPerSide = 6;
const directions = [
  [1, 0],
  [0, 1],
] as const;

export function profiles(masterSha256: string, gray: Uint8Array) {
  if (gray.length !== masterWidth * masterHeight)
    throw new Error("Expected one portrait master");
  return Object.keys(gridProfiles)
    .filter(isGridId)
    .map((grid) => {
      const { columns, rows } = gridProfiles[grid];
      const side = Math.floor(
        Math.min(masterWidth / columns, masterHeight / rows),
      );
      const width = columns * side;
      const height = rows * side;
      const crop = {
        left: Math.floor((masterWidth - width) / 2),
        top: Math.floor((masterHeight - height) / 2),
        width,
        height,
      };
      const signatures: number[][] = [];
      const toneBins = Array<number>(16).fill(0);
      let edgeTotal = 0;
      let edges = 0;
      const pixel = (x: number, y: number) => gray[y * masterWidth + x] ?? 0;
      const step = Math.floor(side / (2 * samplesPerSide));

      for (let tile = 0; tile < rows * columns; tile++) {
        const signature: number[] = [];
        for (let y = 0; y < samplesPerSide; y++) {
          for (let x = 0; x < samplesPerSide; x++) {
            const px = crop.left + (tile % columns) * side + (2 * x + 1) * step;
            const py =
              crop.top + Math.floor(tile / columns) * side + (2 * y + 1) * step;
            const tone = pixel(px, py);
            signature.push(tone);
            const bin = tone >> 4;
            toneBins[bin] = (toneBins[bin] ?? 0) + 1;
            for (const [dx, dy] of directions) {
              edgeTotal += Math.abs(
                tone - pixel(px + dx * step, py + dy * step),
              );
              edges++;
            }
          }
        }
        signatures.push(signature);
      }

      const total = signatures.length * samplesPerSide ** 2;
      const collisions = toneBins.reduce((sum, value) => sum + value ** 2, 0);
      const toneDiversity = Math.floor(
        (1000 * (total ** 2 - collisions)) / total ** 2,
      );
      const edgeContrast = Math.floor((1000 * edgeTotal) / (255 * edges));
      let nearestTileDifference = 0;
      for (const signature of signatures) {
        let nearest = Infinity;
        for (const other of signatures) {
          if (signature === other) continue;
          const difference = signature.reduce(
            (sum, tone, index) => sum + Math.abs(tone - (other[index] ?? 0)),
            0,
          );
          nearest = Math.min(nearest, difference);
        }
        nearestTileDifference += nearest;
      }
      const tileDistinction = Math.floor(
        (1000 * nearestTileDifference) / (255 * total),
      );
      const seed =
        Number.parseInt(
          sha256(`${profileVersion}:${masterSha256}:${grid}`).slice(0, 8),
          16,
        ) || 1;
      const minimumSwaps = constructiveSolution(
        generateBoard(grid, seed),
      ).length;
      return {
        grid,
        columns,
        rows,
        crop,
        seed,
        generatorVersion,
        replayVersion,
        minimumSwaps,
        edgeContrast,
        toneDiversity,
        tileDistinction,
        estimatedDifficulty: Math.min(
          1000,
          Math.round(
            (400 * minimumSwaps) / (columns * rows - 1) +
              0.2 * (1000 - tileDistinction) +
              0.2 * (1000 - edgeContrast) +
              0.2 * (1000 - toneDiversity),
          ),
        ),
      };
    });
}
