import {
  selectTile,
  starter,
  startFirstPlay,
  swapTiles,
} from "@puzivo/first-play";
import {
  type createPuzzleSession,
  puzzleCompletion,
} from "@puzivo/first-play/session";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  type ImageSourcePropType,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import {
  GestureDetector,
  useNativeGesture,
} from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";
import { playerTouchTarget } from "../../assets/design/player-palette";
import { playerStyleVariants, usePlayerAppearance } from "./player-appearance";
import { LanguagePicker, usePlayerText } from "./player-text";
import { PuzzleBoard } from "./puzzle-board";

type RoundPhoto = Readonly<{
  title: string;
  alt: string;
  credit: string;
  image: ImageSourcePropType;
}>;

type RoundAction = Readonly<{
  id: string;
  title: string;
  press: () => void;
  disabled?: boolean;
}>;

export function StarterRound({
  session,
  restart = startFirstPlay,
  photo,
  actions,
  status,
  onInteract,
}: {
  session: ReturnType<typeof createPuzzleSession>;
  restart?: typeof startFirstPlay;
  photo?: RoundPhoto;
  actions: readonly RoundAction[];
  status?: string;
  onInteract?: () => void;
}) {
  const styles = stylesByAppearance[usePlayerAppearance()];
  const playerText = usePlayerText();
  const { messages } = playerText;
  const { width, height } = useWindowDimensions();
  const scroll = useNativeGesture();
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const { game, phase } = snapshot;
  const announcement = playerText.progress(phase);
  useEffect(() => {
    void session.load();
  }, [session]);
  const [preview, setPreview] = useState(false);
  const [hand, setHand] = useState<"left" | "right">("right");
  const [compact, setCompact] = useState(false);
  const select = useCallback(
    (cell: number) => {
      onInteract?.();
      void session.change((current) => selectTile(current, cell));
    },
    [onInteract, session],
  );
  const swap = useCallback(
    (source: number, target: number) => {
      onInteract?.();
      void session.change((current) => swapTiles(current, source, target));
    },
    [onInteract, session],
  );
  const previewLabel = preview ? messages.backToPuzzle : messages.preview;
  const completion = puzzleCompletion(snapshot);
  const solved = completion !== "playing";
  const { columns, rows } = game.board.grid;
  const size = Math.floor(
    Math.min(
      Math.max(0, width - 32) / columns,
      Math.max(48 * rows, height - 326) / rows,
      compact ? 104 : 200,
    ),
  );

  return (
    <SafeAreaView style={styles.screen}>
      <GestureDetector gesture={scroll}>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.page}>
          <View style={styles.bar}>
            <Text style={styles.brand}>
              PUZIVO<Text style={styles.mode}>.</Text>
            </Text>
            <Text style={styles.mode}>{messages.relax}</Text>
          </View>
          <View style={styles.heading}>
            <View style={styles.titleGroup}>
              <Text accessibilityRole="header" style={styles.title}>
                {photo?.title ?? starter.title}
              </Text>
              <Text testID="starter-instructions" style={styles.muted}>
                {messages.nativeSwapInstructions}
              </Text>
            </View>
            {!solved && (
              <Pressable
                testID="starter-preview"
                accessibilityRole="button"
                accessibilityLabel={previewLabel}
                accessibilityState={{ selected: preview }}
                onPress={() => {
                  onInteract?.();
                  setPreview((open) => !open);
                }}
                style={[styles.button, preview && styles.activeButton]}
              >
                <Text style={preview ? styles.activeText : styles.buttonText}>
                  {previewLabel}
                </Text>
              </Pressable>
            )}
          </View>

          <View
            style={[
              styles.boardArea,
              compact && styles.lowerBoard,
              hand === "left" ? styles.leftBoard : styles.rightBoard,
            ]}
          >
            <PuzzleBoard
              game={game}
              size={size}
              frozen={preview || solved}
              blocked={phase === "loading" || phase === "saving"}
              scroll={scroll}
              {...(photo && { source: photo.image, description: photo.alt })}
              onSelect={select}
              onSwap={swap}
            />
          </View>

          {!solved && (
            <View
              style={[
                styles.controls,
                hand === "left" ? styles.leftBoard : styles.rightBoard,
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityHint={
                  hand === "left" ? messages.useRightHand : messages.useLeftHand
                }
                style={styles.button}
                onPress={() =>
                  setHand((current) => (current === "left" ? "right" : "left"))
                }
              >
                <Text style={styles.buttonText}>
                  {hand === "left" ? messages.rightHand : messages.leftHand}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: compact }}
                style={[styles.button, compact && styles.activeButton]}
                onPress={() => setCompact((current) => !current)}
              >
                <Text style={compact ? styles.activeText : styles.buttonText}>
                  {messages.compactBoard}
                </Text>
              </Pressable>
            </View>
          )}

          {announcement && (
            <Text
              accessibilityLiveRegion="polite"
              style={[styles.muted, styles.progress]}
            >
              {announcement}
            </Text>
          )}

          <View style={styles.footer}>
            <Text style={styles.muted}>
              {photo?.credit ?? messages.starterCredit}
            </Text>
            {completion === "complete" && (
              <Text accessibilityLiveRegion="polite" style={styles.mode}>
                {messages.puzzleComplete}
              </Text>
            )}
          </View>
          <LanguagePicker />
          {status ? (
            <Text accessibilityRole="alert" style={styles.muted}>
              {status}
            </Text>
          ) : null}
        </ScrollView>
      </GestureDetector>
      <View style={styles.photoAction}>
        {solved && (
          <Pressable
            testID="starter-replay"
            accessibilityRole="button"
            disabled={phase === "saving"}
            style={[styles.button, styles.activeButton]}
            onPress={() => {
              void session.change(restart);
            }}
          >
            <Text style={styles.activeText}>{messages.playAgain}</Text>
          </Pressable>
        )}
        {actions.map(({ id, title, press, disabled }) => (
          <Pressable
            key={id}
            testID={id}
            accessibilityRole="button"
            disabled={disabled}
            style={styles.button}
            onPress={press}
          >
            <Text style={styles.buttonText}>{title}</Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

const stylesByAppearance = playerStyleVariants((palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: palette.background },
    scroll: { flex: 1 },
    photoAction: {
      alignSelf: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "flex-start",
      gap: 8,
      width: "100%",
      maxWidth: 464,
      paddingHorizontal: 16,
      paddingBottom: 8,
    },
    page: {
      alignSelf: "center",
      width: "100%",
      maxWidth: 464,
      flexGrow: 1,
      paddingHorizontal: 16,
      paddingBottom: 20,
    },
    bar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      borderBottomWidth: 1,
      borderBottomColor: palette.divider,
      paddingVertical: 12,
    },
    brand: {
      color: palette.foreground,
      letterSpacing: 2,
      fontWeight: "800",
      fontSize: 21,
    },
    mode: { color: palette.accent, fontWeight: "600", fontSize: 14 },
    heading: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "flex-end",
      justifyContent: "space-between",
      gap: 8,
      paddingTop: 20,
      paddingBottom: 14,
    },
    titleGroup: { flexShrink: 1 },
    title: {
      color: palette.foreground,
      fontWeight: "700",
      fontSize: 27,
      marginBottom: 4,
    },
    muted: { color: palette.muted, fontSize: 14 },
    button: {
      borderColor: palette.border,
      backgroundColor: palette.surface,
      borderWidth: 1,
      borderRadius: 10,
      minHeight: playerTouchTarget,
      minWidth: playerTouchTarget,
      paddingHorizontal: 12,
      paddingVertical: 8,
      justifyContent: "center",
    },
    buttonText: { color: palette.foreground, fontWeight: "600", fontSize: 14 },
    activeButton: {
      backgroundColor: palette.accent,
      borderColor: palette.accent,
    },
    activeText: { color: palette.accentText, fontWeight: "600", fontSize: 14 },
    boardArea: { maxWidth: "100%" },
    lowerBoard: { marginTop: "auto" },
    leftBoard: { alignSelf: "flex-start" },
    rightBoard: { alignSelf: "flex-end" },
    controls: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
    progress: { marginTop: 12 },
    footer: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 10,
      marginTop: 14,
    },
  }),
);
