import type { PlayerCatalog } from "../player.js";

export const italian = {
  language: "Lingua",
  deviceLanguage: "Usa la lingua del dispositivo",
  localePreferenceFailed:
    "Non è possibile salvare la lingua scelta su questo dispositivo.",
  relax: "Svago",
  swapInstructions: "Tocca due tessere o trascinane una per scambiarle.",
  nativeSwapInstructions: "Trascina una tessera o toccane due per scambiarle.",
  preview: "Anteprima",
  backToPuzzle: "Torna al puzzle",
  photoPuzzle: "Puzzle fotografico",
  tileLocation: "Tessera {piece}, riga {row}, colonna {column}",
  leftHand: "Mano sinistra",
  rightHand: "Mano destra",
  useLeftHand: "Usa la disposizione per la mano sinistra",
  useRightHand: "Usa la disposizione per la mano destra",
  compactBoard: "Griglia compatta",
  loadingPuzzle: "Caricamento del puzzle salvato…",
  volatileProgress:
    "Non è possibile salvare i progressi su questo dispositivo.",
  catalogResumeUnavailable:
    "Non è possibile riprendere il puzzle automaticamente.",
  saveFailed: "Non è stato possibile salvare la mossa. Riprova.",
  reloadedProgress: "Il puzzle è stato ripristinato dal salvataggio.",
  starterCredit: "Foto del National Park Service degli Stati Uniti",
  starterDescription:
    "Il monte Rainier dietro il lago Tipsoo e un prato verde in estate",
  puzzleComplete: "Puzzle completato",
  playAgain: "Gioca di nuovo",
  playOwnPhoto: "Gioca con una tua foto",
  backToStarter: "Torna al lago Tipsoo",
  offlineCatalog: "Puzzle offline",
  backToCatalog: "Torna ai puzzle offline",
  playLocalPhoto: "Gioca con una foto del dispositivo",
  myPhoto: "La mia foto",
  localPhotoDescription: "La tua foto sul dispositivo",
  localPhotoNotice: "La tua foto rimane su questo dispositivo.",
  chooseNativePhoto: "Scegli una foto",
  chooseWebPhoto: "Scegli una foto JPEG o PNG",
  difficulty: "Difficoltà",
  gridSize: "{columns} × {rows}",
  webGridSize: "{columns} colonne × {rows} righe",
  cropPosition: "Posizione del ritaglio",
  cropLeft: "Sinistra",
  cropCenter: "Centro",
  cropRight: "Destra",
  cropTop: "In alto",
  cropBottom: "In basso",
  cropPreview: "Anteprima del ritaglio",
  playPhoto: "Gioca con questa foto",
  photoTooSmall:
    "Scegli una foto con una risoluzione maggiore o un puzzle più facile.",
  preparingPhoto: "Preparazione della foto…",
  photoPreviewUnavailable:
    "L’anteprima della foto non è disponibile in questo browser.",
  photoOpenFailed: "Non è stato possibile aprire questa foto.",
  photoPreparationFailed:
    "Non è stato possibile preparare la foto per il puzzle.",
  webPhotoSizeLimit: "Scegli una foto JPEG o PNG di massimo 10 MB.",
  webPhotoFormatLimit:
    "Scegli una foto JPEG o PNG valida di massimo 24 megapixel.",
  webPhotoTooLarge: "La foto è troppo grande per essere aperta.",
  nativePhotoDimensionLimit:
    "Scegli una foto salvata su questo dispositivo di massimo 24 megapixel.",
  nativePhotoSizeLimit: "Scegli una foto di massimo 10 MB.",
  nativePhotoFormatLimit: "Scegli una foto JPEG, PNG, HEIF o WebP.",
} satisfies PlayerCatalog;
