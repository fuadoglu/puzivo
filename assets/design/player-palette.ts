export const playerPalettes = {
  dark: {
    background: "#101113",
    foreground: "#f5f5ef",
    muted: "#b3b9b0",
    surface: "#212821",
    border: "#788374",
    divider: "#333833",
    accent: "#daf69b",
    accentText: "#101113",
    board: "#263329",
  },
  light: {
    background: "#f5f5ef",
    foreground: "#182217",
    muted: "#43533e",
    surface: "#e8efe0",
    border: "#607259",
    divider: "#d7ddd4",
    accent: "#355d20",
    accentText: "#f5f5ef",
    board: "#d9e4d2",
  },
} as const;

export type PlayerPalette = (typeof playerPalettes)[keyof typeof playerPalettes];

export const playerTouchTarget = 48;

export const photoControls = {
  seam: "#101113aa",
  highlight: "#daf69b",
  focus: "#f5f5ef",
} as const;
