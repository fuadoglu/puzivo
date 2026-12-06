import type { Locale, shippedLocales } from "./index.js";

const english = {
  language: "Language",
  deviceLanguage: "Use device language",
  localePreferenceFailed: "Language preference is unavailable on this device.",
  relax: "Relax",
  swapInstructions: "Tap two pieces or drag one to swap.",
  nativeSwapInstructions: "Drag a piece or tap two to swap.",
  preview: "Preview",
  backToPuzzle: "Back to puzzle",
  photoPuzzle: "Photo puzzle",
  tileLocation: "Piece {piece}, row {row}, column {column}",
  leftHand: "Left hand",
  rightHand: "Right hand",
  useLeftHand: "Use left-hand layout",
  useRightHand: "Use right-hand layout",
  compactBoard: "Compact board",
  loadingPuzzle: "Loading saved puzzle…",
  volatileProgress: "Progress cannot be saved on this device.",
  catalogResumeUnavailable: "Automatic puzzle resume is unavailable.",
  saveFailed: "Move could not be saved. Try again.",
  reloadedProgress: "Puzzle reloaded from saved progress.",
  starterCredit: "Photo by the National Park Service",
  starterDescription:
    "Mount Rainier above Tipsoo Lake and a green summer meadow",
  puzzleComplete: "Puzzle complete",
  playAgain: "Play again",
  playOwnPhoto: "Play your own photo",
  backToStarter: "Back to Tipsoo Lake",
  offlineCatalog: "Offline puzzles",
  backToCatalog: "Back to offline puzzles",
  playLocalPhoto: "Play a local photo",
  myPhoto: "My photo",
  localPhotoDescription: "Your local photo",
  localPhotoNotice: "Your photo stays on this device.",
  chooseNativePhoto: "Choose a photo",
  chooseWebPhoto: "Choose a JPEG or PNG photo",
  difficulty: "Difficulty",
  gridSize: "{columns} × {rows}",
  webGridSize: "{columns} × {rows} pieces",
  cropPosition: "Crop position",
  cropLeft: "Left",
  cropCenter: "Center",
  cropRight: "Right",
  cropTop: "Top",
  cropBottom: "Bottom",
  cropPreview: "Cropped photo preview",
  playPhoto: "Play photo",
  photoTooSmall: "Choose a larger photo or an easier puzzle.",
  preparingPhoto: "Preparing photo…",
  photoPreviewUnavailable: "Photo preview is unavailable on this browser.",
  photoOpenFailed: "This photo could not be opened.",
  photoPreparationFailed: "The photo could not be prepared for play.",
  webPhotoSizeLimit: "Choose a JPEG or PNG photo no larger than 10 MB.",
  webPhotoFormatLimit: "Choose a valid JPEG or PNG photo up to 24 megapixels.",
  webPhotoTooLarge: "The photo is too large to open.",
  nativePhotoDimensionLimit:
    "Choose a photo stored on this device, up to 24 megapixels.",
  nativePhotoSizeLimit: "Choose a photo no larger than 10 MB.",
  nativePhotoFormatLimit: "Choose a JPEG, PNG, HEIF or WebP photo.",
} as const;

export type PlayerCatalog = Readonly<Record<keyof typeof english, string>>;

type PhotoInputErrorKey =
  | "webPhotoSizeLimit"
  | "webPhotoFormatLimit"
  | "webPhotoTooLarge"
  | "nativePhotoDimensionLimit"
  | "nativePhotoSizeLimit"
  | "nativePhotoFormatLimit";

export class PhotoInputError extends Error {
  constructor(readonly key: PhotoInputErrorKey) {
    super(key);
  }
}

const releasedCatalogs: Record<(typeof shippedLocales)[number], PlayerCatalog> =
  {
    en: english,
  };

const progressKeys = {
  loading: "loadingPuzzle",
  volatile: "volatileProgress",
  failed: "saveFailed",
  reloaded: "reloadedProgress",
  ready: null,
  saving: null,
} as const;

export function createPlayerText(locale: Locale) {
  const activeLocale = Object.hasOwn(releasedCatalogs, locale)
    ? (locale as keyof typeof releasedCatalogs)
    : "en";
  const messages = releasedCatalogs[activeLocale];
  const number = new Intl.NumberFormat(activeLocale, { useGrouping: false });

  function format(template: string, values: Readonly<Record<string, number>>) {
    return template.replace(/\{([a-z]+)\}/g, (token, key: string) => {
      const value = values[key];
      return typeof value === "number" ? number.format(value) : token;
    });
  }

  return {
    messages,
    photoOpenError(error: unknown) {
      return error instanceof PhotoInputError
        ? messages[error.key]
        : messages.photoOpenFailed;
    },
    progress(phase: keyof typeof progressKeys) {
      const key = progressKeys[phase];
      return key ? messages[key] : null;
    },
    tileLocation(piece: number, row: number, column: number) {
      return format(messages.tileLocation, { piece, row, column });
    },
    gridSize(columns: number, rows: number, includeLabel = false) {
      const template = includeLabel ? messages.webGridSize : messages.gridSize;
      return format(template, { columns, rows });
    },
  };
}
