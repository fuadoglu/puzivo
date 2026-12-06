import type { PlayerCatalog } from "../player.js";

export const german = {
  language: "Sprache",
  deviceLanguage: "Gerätesprache verwenden",
  localePreferenceFailed:
    "Die Spracheinstellung lässt sich auf diesem Gerät nicht speichern.",
  relax: "Entspannen",
  swapInstructions:
    "Tippe zwei Teile an oder ziehe eines, um die Positionen zu tauschen.",
  nativeSwapInstructions:
    "Ziehe ein Teil oder tippe zwei an, um sie zu tauschen.",
  preview: "Vorschau",
  backToPuzzle: "Zurück zum Puzzle",
  photoPuzzle: "Fotopuzzle",
  tileLocation: "Teil {piece}, Zeile {row}, Spalte {column}",
  leftHand: "Linke Hand",
  rightHand: "Rechte Hand",
  useLeftHand: "Layout für die linke Hand verwenden",
  useRightHand: "Layout für die rechte Hand verwenden",
  compactBoard: "Kompaktes Spielfeld",
  loadingPuzzle: "Gespeichertes Puzzle wird geladen…",
  volatileProgress:
    "Der Fortschritt lässt sich auf diesem Gerät nicht speichern.",
  catalogResumeUnavailable:
    "Das Puzzle kann nicht automatisch fortgesetzt werden.",
  saveFailed: "Der Zug konnte nicht gespeichert werden. Versuche es erneut.",
  reloadedProgress:
    "Das Puzzle wurde mit dem gespeicherten Fortschritt geladen.",
  starterCredit: "Foto vom US-amerikanischen National Park Service",
  starterDescription:
    "Der Mount Rainier über dem Tipsoo Lake und einer grünen Sommerwiese",
  puzzleComplete: "Puzzle gelöst",
  playAgain: "Erneut spielen",
  playOwnPhoto: "Mit eigenem Foto spielen",
  backToStarter: "Zurück zum Tipsoo Lake",
  offlineCatalog: "Offline-Puzzles",
  backToCatalog: "Zurück zu den Offline-Puzzles",
  playLocalPhoto: "Mit einem Foto vom Gerät spielen",
  myPhoto: "Mein Foto",
  localPhotoDescription: "Dein Foto auf dem Gerät",
  localPhotoNotice: "Dein Foto bleibt auf diesem Gerät.",
  chooseNativePhoto: "Foto auswählen",
  chooseWebPhoto: "JPEG- oder PNG-Foto auswählen",
  difficulty: "Schwierigkeit",
  gridSize: "{columns} × {rows}",
  webGridSize: "{columns} Spalten × {rows} Zeilen",
  cropPosition: "Bildausschnitt",
  cropLeft: "Links",
  cropCenter: "Mitte",
  cropRight: "Rechts",
  cropTop: "Oben",
  cropBottom: "Unten",
  cropPreview: "Vorschau des Bildausschnitts",
  playPhoto: "Mit diesem Foto spielen",
  photoTooSmall: "Wähle ein größeres Foto oder ein leichteres Puzzle.",
  preparingPhoto: "Foto wird vorbereitet…",
  photoPreviewUnavailable:
    "In diesem Browser ist keine Fotovorschau verfügbar.",
  photoOpenFailed: "Dieses Foto konnte nicht geöffnet werden.",
  photoPreparationFailed:
    "Das Foto konnte nicht für das Puzzle vorbereitet werden.",
  webPhotoSizeLimit: "Wähle ein JPEG- oder PNG-Foto mit höchstens 10 MB.",
  webPhotoFormatLimit:
    "Wähle ein gültiges JPEG- oder PNG-Foto mit höchstens 24 Megapixeln.",
  webPhotoTooLarge: "Das Foto ist zu groß und lässt sich nicht öffnen.",
  nativePhotoDimensionLimit:
    "Wähle ein auf diesem Gerät gespeichertes Foto mit höchstens 24 Megapixeln.",
  nativePhotoSizeLimit: "Wähle ein Foto mit höchstens 10 MB.",
  nativePhotoFormatLimit: "Wähle ein Foto im Format JPEG, PNG, HEIF oder WebP.",
} satisfies PlayerCatalog;
