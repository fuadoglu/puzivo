import {
  generateBoard,
  gridProfiles,
} from "../../packages/game-engine/dist/index.js";
import golden from "../../specs/generator-vectors.json";

const supported = Object.entries(gridProfiles);
for (const { n, seed, board } of golden.vectors) {
  const profile = supported.find(
    ([, { columns, rows }]) => columns * rows === n,
  );
  if (!profile) throw new Error(`No profile has ${n} tiles`);
  const generated = generateBoard(profile[0], seed).tiles;
  if (JSON.stringify(generated) !== JSON.stringify(board)) {
    throw new Error(`Golden vector mismatch for ${profile[0]} seed ${seed}`);
  }
}
globalThis.print(`${golden.vectors.length} generator vectors passed`);
