import { useColorScheme } from "react-native";
import {
  type PlayerPalette,
  playerPalettes,
} from "../../assets/design/player-palette";

export function usePlayerAppearance() {
  return useColorScheme() === "light" ? "light" : "dark";
}

export function playerStyleVariants<Styles>(
  createStyles: (palette: PlayerPalette) => Styles,
) {
  return {
    dark: createStyles(playerPalettes.dark),
    light: createStyles(playerPalettes.light),
  };
}
