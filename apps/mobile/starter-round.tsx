import {
  isSolved,
  selectTile,
  starter,
  startFirstPlay,
  swapTiles,
} from "@puzivo/first-play";
import type { createPuzzleSession } from "@puzivo/first-play/session";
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
import { LanguagePicker, usePlayerText } from "./player-text";
import { PuzzleBoard } from "./puzzle-board";

const accent = "#DAF69B";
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
}: {
  session: ReturnType<typeof createPuzzleSession>;
  restart?: typeof startFirstPlay;
  photo?: RoundPhoto;
  actions: readonly RoundAction[];
  status?: string;
}) {
  const playerText = usePlayerText();
  const { messages } = playerText;
  const { width, height } = useWindowDimensions();
  const scroll = useNativeGesture();
  const { game, phase } = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
  );
  const announcement = playerText.progress(phase);
  useEffect(() => {
    void session.load();
  }, [session]);
  const [preview, setPreview] = useState(false);
  const [hand, setHand] = useState<"left" | "right">("right");
  const [compact, setCompact] = useState(false);
  const select = useCallback(
    (cell: number) => {
      void session.change((current) => selectTile(current, cell));
    },
    [session],
  );
  const swap = useCallback(
    (source: number, target: number) => {
      void session.change((current) => swapTiles(current, source, target));
    },
    [session],
  );
  const previewLabel = preview ? messages.backToPuzzle : messages.preview;
  const complete = isSolved(game.board);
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
            {!complete && (
              <Pressable
                testID="starter-preview"
                accessibilityRole="button"
                accessibilityLabel={previewLabel}
                accessibilityState={{ selected: preview }}
                onPress={() => setPreview((open) => !open)}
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
              frozen={preview || complete}
              blocked={phase === "loading" || phase === "saving"}
              scroll={scroll}
              {...(photo && { source: photo.image, description: photo.alt })}
              onSelect={select}
              onSwap={swap}
            />
          </View>

          {!complete && (
            <View
              style={[
                styles.controls,
                hand === "left" ? styles.leftBoard : styles.rightBoard,
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  hand === "left" ? messages.useRightHand : messages.useLeftHand
                }
                style={styles.button}
                onPress={() =>
                  setHand((current) => (current === "left" ? "right" : "left"))
                }
              >
                <Text style={styles.buttonText}>
                  {hand === "left" ? messages.leftHand : messages.rightHand}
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
            {complete && (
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
        {complete && (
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#101113" },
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
    borderBottomColor: "#333833",
    paddingVertical: 12,
  },
  brand: {
    color: "#F5F5EF",
    letterSpacing: 2,
    fontWeight: "800",
    fontSize: 21,
  },
  mode: { color: accent, fontWeight: "600", fontSize: 14 },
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
  title: { color: "#F5F5EF", fontWeight: "700", fontSize: 27, marginBottom: 4 },
  muted: { color: "#B3B9B0", fontSize: 14 },
  button: {
    borderColor: "#525C4E",
    backgroundColor: "#212821",
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 8,
    justifyContent: "center",
  },
  buttonText: { color: "#F5F5EF", fontWeight: "600", fontSize: 14 },
  activeButton: { backgroundColor: accent, borderColor: accent },
  activeText: { color: "#101113", fontWeight: "600", fontSize: 14 },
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
});
