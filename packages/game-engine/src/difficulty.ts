import { type GridId, gridProfiles, isGridId } from "./board.js";

const gridOrder = Object.keys(gridProfiles) as GridId[];
const waveLength = 3;

type RelaxOutcome =
  | Readonly<{ status: "abandoned"; grid: GridId }>
  | Readonly<{
      status: "solved";
      grid: GridId;
      elapsedMs: number;
      assists: number;
      transpositionCost: number;
      minimumTranspositions: number;
    }>;

type CalibratedProfile = Readonly<{
  grid: GridId;
  fastMs: number;
  slowMs: number;
}>;

type DifficultyInput =
  | Readonly<{ mode: "ranked"; frozenGrid: GridId }>
  | Readonly<{
      mode: "relax";
      currentGrid: GridId;
      // Grids already screened against the chosen image and device constraints.
      eligibleGrids: readonly GridId[];
      calibration: readonly CalibratedProfile[];
      completedTutorial: boolean;
      // Supply the last three finalized outcomes from the current adaptation wave.
      wave: readonly RelaxOutcome[];
    }>;

function isPositiveInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

function classify(outcome: RelaxOutcome, profile: CalibratedProfile): number {
  if (outcome.status === "abandoned") return -1;
  const { elapsedMs, assists, transpositionCost, minimumTranspositions } =
    outcome;
  if (
    !isPositiveInteger(elapsedMs) ||
    !Number.isSafeInteger(assists) ||
    assists < 0 ||
    !isPositiveInteger(minimumTranspositions) ||
    !isPositiveInteger(transpositionCost) ||
    transpositionCost < minimumTranspositions
  )
    throw new RangeError("Invalid Relax outcome");

  if (elapsedMs >= profile.slowMs || assists > 0) return -1;
  if (
    elapsedMs <= profile.fastMs &&
    transpositionCost - minimumTranspositions <= minimumTranspositions
  )
    return 1;
  return 0;
}

export function selectPuzzleGrid(input: DifficultyInput): GridId {
  if (input.mode === "ranked") {
    if (!isGridId(input.frozenGrid))
      throw new RangeError("Invalid frozen grid");
    return input.frozenGrid;
  }

  if (
    !isGridId(input.currentGrid) ||
    input.eligibleGrids.some((grid) => !isGridId(grid))
  ) {
    throw new RangeError("Invalid Relax grid");
  }
  const eligible = gridOrder.filter((grid) =>
    input.eligibleGrids.includes(grid),
  );
  const currentIndex = eligible.indexOf(input.currentGrid);
  if (currentIndex < 0) {
    const currentLevel = gridOrder.indexOf(input.currentGrid);
    const fallback =
      eligible
        .filter((grid) => gridOrder.indexOf(grid) <= currentLevel)
        .at(-1) ?? eligible[0];
    if (!fallback)
      throw new RangeError("No eligible grid for this image and device");
    return fallback;
  }

  if (!input.completedTutorial || input.wave.length < waveLength)
    return input.currentGrid;
  if (input.wave.length !== waveLength)
    throw new RangeError("Invalid Relax adaptation wave");
  if (input.wave.some(({ grid }) => grid !== input.currentGrid))
    return input.currentGrid;

  const profiles = input.calibration.filter(
    ({ grid }) => grid === input.currentGrid,
  );
  const profile = profiles[0];
  if (!profile) return input.currentGrid;
  if (
    profiles.length !== 1 ||
    !isPositiveInteger(profile.fastMs) ||
    !isPositiveInteger(profile.slowMs) ||
    profile.fastMs >= profile.slowMs
  )
    throw new RangeError("Invalid Relax calibration");

  const outcomes = input.wave.map((outcome) => classify(outcome, profile));
  if (outcomes.filter((outcome) => outcome < 0).length >= 2) {
    return eligible[currentIndex - 1] ?? input.currentGrid;
  }
  if (outcomes.every((outcome) => outcome > 0)) {
    return eligible[currentIndex + 1] ?? input.currentGrid;
  }
  return input.currentGrid;
}
