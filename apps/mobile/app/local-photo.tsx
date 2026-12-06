import { playerTouchTarget } from "../../../assets/design/player-palette";
import { playerStyleVariants, usePlayerAppearance } from "../player-appearance";
import { isSolved, selectTile, swapTiles } from "@puzivo/first-play";
import {
  localPhotoGrids,
  type LocalPhotoGrid,
  localPhotoGridSize,
  photoCrop,
  startLocalPhoto,
} from "@puzivo/first-play/local-photo";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import {
  GestureDetector,
  useNativeGesture,
} from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  chooseLocalImage,
  cropLocalImage,
  type LocalImage,
  removePhotoCopy,
} from "../local-photo-image";
import { usePlayerText } from "../player-text";
import { PuzzleBoard } from "../puzzle-board";

type Round = Readonly<{
  path: string;
  seed: number;
  game: ReturnType<typeof startLocalPhoto>;
}>;

function Choice({
  label,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const styles = stylesByAppearance[usePlayerAppearance()];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      style={[styles.button, selected && styles.selected]}
      onPress={onPress}
    >
      <Text style={selected ? styles.selectedText : styles.buttonText}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function LocalPhoto() {
  const styles = stylesByAppearance[usePlayerAppearance()];
  const playerText = usePlayerText();
  const { messages } = playerText;
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const scroll = useNativeGesture();
  const [image, setImage] = useState<LocalImage | null>(null);
  const [grid, setGrid] = useState<LocalPhotoGrid>("2x3");
  const [position, setPosition] = useState(50);
  const [round, setRound] = useState<Round | null>(null);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const action = useRef(0);
  const imagePath = image?.uri;
  const roundPath = round?.path;
  const crop = image ? photoCrop(image, grid, position) : null;
  const previewWidth = Math.min(208, Math.max(0, width - 32));
  const { columns, rows } = localPhotoGridSize(grid);
  const size = Math.floor(
    Math.min(
      Math.max(0, width - 32) / columns,
      Math.max(48 * rows, height - 314) / rows,
      180,
    ),
  );
  const complete = round ? isSolved(round.game.board) : false;

  useEffect(
    () => () => {
      action.current++;
    },
    [],
  );
  useEffect(
    () => () => {
      if (imagePath) removePhotoCopy(imagePath);
    },
    [imagePath],
  );
  useEffect(
    () => () => {
      if (roundPath) removePhotoCopy(roundPath);
    },
    [roundPath],
  );

  const select = useCallback((cell: number) => {
    setRound(
      (current) =>
        current && { ...current, game: selectTile(current.game, cell) },
    );
  }, []);
  const swap = useCallback((source: number, target: number) => {
    setRound(
      (current) =>
        current && {
          ...current,
          game: swapTiles(current.game, source, target),
        },
    );
  }, []);

  async function choose() {
    const ticket = ++action.current;
    setBusy(true);
    setError("");
    try {
      const next = await chooseLocalImage();
      if (!next) return;
      if (ticket !== action.current) {
        removePhotoCopy(next.uri);
        return;
      }
      setPosition(50);
      setImage(next);
    } catch (problem) {
      if (ticket === action.current)
        setError(playerText.photoOpenError(problem));
    } finally {
      if (ticket === action.current) setBusy(false);
    }
  }

  async function start() {
    if (!image || !crop || busy || size < 48) return;
    const ticket = ++action.current;
    setBusy(true);
    setError("");
    try {
      const path = await cropLocalImage(image, crop, localPhotoGridSize(grid));
      if (ticket !== action.current) {
        removePhotoCopy(path);
        return;
      }
      const seed = Math.floor(Math.random() * 0xffffffff) + 1;
      setPreview(false);
      setRound({ path, seed, game: startLocalPhoto(grid, seed) });
      setImage(null);
    } catch {
      if (ticket === action.current) setError(messages.photoPreparationFailed);
    } finally {
      if (ticket === action.current) setBusy(false);
    }
  }

  function exit() {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  return (
    <SafeAreaView style={styles.screen}>
      <GestureDetector gesture={scroll}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.controls}>
            <Choice label={messages.backToStarter} onPress={exit} />
          </View>
          <Text style={styles.title} accessibilityRole="header">
            {round ? messages.myPhoto : messages.playLocalPhoto}
          </Text>
          {round ? (
            <>
              {!complete && (
                <View style={styles.controls}>
                  <Choice
                    label={preview ? messages.backToPuzzle : messages.preview}
                    selected={preview}
                    onPress={() => setPreview((shown) => !shown)}
                  />
                </View>
              )}
              <View style={styles.board}>
                <PuzzleBoard
                  game={round.game}
                  size={size}
                  frozen={complete || preview}
                  blocked={false}
                  source={{ uri: round.path }}
                  description={messages.localPhotoDescription}
                  scroll={scroll}
                  onSelect={select}
                  onSwap={swap}
                />
              </View>
              {complete && (
                <View style={styles.controls}>
                  <Text accessibilityLiveRegion="polite" style={styles.outcome}>
                    {messages.puzzleComplete}
                  </Text>
                  <Choice
                    label={messages.playAgain}
                    onPress={() => {
                      setRound({
                        ...round,
                        game: startLocalPhoto(grid, round.seed),
                      });
                    }}
                  />
                </View>
              )}
            </>
          ) : (
            <>
              <Text style={styles.muted}>{messages.localPhotoNotice}</Text>
              <View style={styles.controls}>
                <Choice
                  label={messages.chooseNativePhoto}
                  disabled={busy}
                  onPress={() => {
                    void choose();
                  }}
                />
              </View>
              {image && (
                <>
                  <Text style={styles.label}>{messages.difficulty}</Text>
                  <View style={styles.controls}>
                    {localPhotoGrids.map((choice) => {
                      const { columns, rows } = localPhotoGridSize(choice);
                      return (
                        <Choice
                          key={choice}
                          label={playerText.gridSize(columns, rows)}
                          selected={grid === choice}
                          disabled={busy || width - 32 < 48 * columns}
                          onPress={() => setGrid(choice)}
                        />
                      );
                    })}
                  </View>
                  {crop ? (
                    <>
                      <Text style={styles.label}>{messages.cropPosition}</Text>
                      <View style={styles.controls}>
                        {[0, 50, 100].map((anchor, index) => (
                          <Choice
                            key={anchor}
                            label={
                              (image.width - crop.width >
                              image.height - crop.height
                                ? [
                                    messages.cropLeft,
                                    messages.cropCenter,
                                    messages.cropRight,
                                  ]
                                : [
                                    messages.cropTop,
                                    messages.cropCenter,
                                    messages.cropBottom,
                                  ])[index] ?? messages.cropCenter
                            }
                            selected={position === anchor}
                            disabled={busy}
                            onPress={() => setPosition(anchor)}
                          />
                        ))}
                      </View>
                      <View
                        style={[
                          styles.preview,
                          {
                            width: previewWidth,
                            height: (previewWidth * crop.height) / crop.width,
                          },
                        ]}
                      >
                        <Image
                          source={{ uri: image.uri }}
                          accessibilityLabel={messages.cropPreview}
                          accessible
                          resizeMode="stretch"
                          style={{
                            position: "absolute",
                            left: (-crop.x * previewWidth) / crop.width,
                            top: (-crop.y * previewWidth) / crop.width,
                            width: (image.width * previewWidth) / crop.width,
                            height: (image.height * previewWidth) / crop.width,
                          }}
                        />
                      </View>
                      <View style={styles.controls}>
                        <Choice
                          label={messages.playPhoto}
                          disabled={busy || size < 48}
                          onPress={() => {
                            void start();
                          }}
                        />
                      </View>
                    </>
                  ) : (
                    <Text style={styles.muted}>{messages.photoTooSmall}</Text>
                  )}
                </>
              )}
              {busy && (
                <Text accessibilityLiveRegion="polite" style={styles.muted}>
                  {messages.preparingPhoto}
                </Text>
              )}
              {error && (
                <Text accessibilityRole="alert" style={styles.muted}>
                  {error}
                </Text>
              )}
            </>
          )}
        </ScrollView>
      </GestureDetector>
    </SafeAreaView>
  );
}

const stylesByAppearance = playerStyleVariants((palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: palette.background },
    content: {
      alignSelf: "center",
      width: "100%",
      maxWidth: 464,
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 16,
    },
    controls: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
    },
    title: { color: palette.foreground, fontSize: 27, fontWeight: "700" },
    label: { color: palette.foreground, fontSize: 15, fontWeight: "600" },
    muted: { color: palette.muted, fontSize: 14 },
    button: {
      minHeight: playerTouchTarget,
      minWidth: playerTouchTarget,
      paddingHorizontal: 12,
      paddingVertical: 8,
      justifyContent: "center",
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 10,
      backgroundColor: palette.surface,
    },
    buttonText: { color: palette.foreground, fontWeight: "600" },
    selected: { backgroundColor: palette.accent, borderColor: palette.accent },
    selectedText: { color: palette.accentText, fontWeight: "600" },
    preview: { alignSelf: "center", overflow: "hidden", borderRadius: 12 },
    board: { alignSelf: "center" },
    outcome: { color: palette.accent, fontWeight: "600" },
  }),
);
