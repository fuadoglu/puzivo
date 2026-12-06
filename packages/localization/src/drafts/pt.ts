import type { PlayerCatalog } from "../player.js";

export const portuguese = {
  language: "Idioma",
  deviceLanguage: "Usar o idioma do dispositivo",
  localePreferenceFailed:
    "Não é possível salvar a preferência de idioma neste dispositivo.",
  relax: "Relaxar",
  swapInstructions:
    "Toque em duas peças ou arraste uma para trocar as posições.",
  nativeSwapInstructions:
    "Arraste uma peça ou toque em duas para trocá-las de lugar.",
  preview: "Prévia",
  backToPuzzle: "Voltar ao quebra-cabeça",
  photoPuzzle: "Quebra-cabeça de foto",
  tileLocation: "Peça {piece}, linha {row}, coluna {column}",
  leftHand: "Mão esquerda",
  rightHand: "Mão direita",
  useLeftHand: "Usar o layout para a mão esquerda",
  useRightHand: "Usar o layout para a mão direita",
  compactBoard: "Tabuleiro compacto",
  loadingPuzzle: "Carregando o quebra-cabeça salvo…",
  volatileProgress: "Não é possível salvar o progresso neste dispositivo.",
  catalogResumeUnavailable:
    "Não é possível retomar o quebra-cabeça automaticamente.",
  saveFailed: "Não foi possível salvar a jogada. Tente novamente.",
  reloadedProgress:
    "O quebra-cabeça foi restaurado a partir do progresso salvo.",
  starterCredit: "Foto do Serviço de Parques Nacionais dos Estados Unidos",
  starterDescription:
    "O monte Rainier atrás do lago Tipsoo e de um prado verde no verão",
  puzzleComplete: "Quebra-cabeça concluído",
  playAgain: "Jogar de novo",
  playOwnPhoto: "Jogar com sua própria foto",
  backToStarter: "Voltar ao lago Tipsoo",
  offlineCatalog: "Quebra-cabeças offline",
  backToCatalog: "Voltar aos quebra-cabeças offline",
  playLocalPhoto: "Jogar com uma foto do dispositivo",
  myPhoto: "Minha foto",
  localPhotoDescription: "Sua foto no dispositivo",
  localPhotoNotice: "Sua foto fica neste dispositivo.",
  chooseNativePhoto: "Escolher uma foto",
  chooseWebPhoto: "Escolher uma foto JPEG ou PNG",
  difficulty: "Dificuldade",
  gridSize: "{columns} × {rows}",
  webGridSize: "{columns} colunas × {rows} linhas",
  cropPosition: "Posição do recorte",
  cropLeft: "Esquerda",
  cropCenter: "Centro",
  cropRight: "Direita",
  cropTop: "Acima",
  cropBottom: "Abaixo",
  cropPreview: "Prévia do recorte",
  playPhoto: "Jogar com esta foto",
  photoTooSmall:
    "Escolha uma foto com maior resolução ou um quebra-cabeça mais fácil.",
  preparingPhoto: "Preparando a foto…",
  photoPreviewUnavailable:
    "A prévia da foto não está disponível neste navegador.",
  photoOpenFailed: "Não foi possível abrir esta foto.",
  photoPreparationFailed:
    "Não foi possível preparar a foto para o quebra-cabeça.",
  webPhotoSizeLimit: "Escolha uma foto JPEG ou PNG de até 10 MB.",
  webPhotoFormatLimit:
    "Escolha uma foto JPEG ou PNG válida de até 24 megapixels.",
  webPhotoTooLarge: "A foto é grande demais para ser aberta.",
  nativePhotoDimensionLimit:
    "Escolha uma foto de até 24 megapixels armazenada neste dispositivo.",
  nativePhotoSizeLimit: "Escolha uma foto de até 10 MB.",
  nativePhotoFormatLimit: "Escolha uma foto JPEG, PNG, HEIF ou WebP.",
} satisfies PlayerCatalog;
