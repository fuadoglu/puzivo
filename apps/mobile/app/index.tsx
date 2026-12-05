import {
  describeTiles,
  isSolved,
  selectTile,
  starter,
  startFirstPlay,
} from "@puzivo/first-play";
import { useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import photo from "../../../assets/starter/tipsoo-lake.jpg";

const accent = "#DAF69B";

export default function Home() {
  const { width, height } = useWindowDimensions();
  const [game, setGame] = useState(startFirstPlay);
  const [preview, setPreview] = useState(false);
  const previewLabel = preview ? "Back to puzzle" : "Preview";
  const complete = isSolved(game.board);
  const { columns, rows } = game.board.grid;
  const boardWidth =
    Math.floor(
      Math.min(width - 32, Math.max(192, ((height - 240) * 2) / 3), 400) /
        columns,
    ) * columns;
  const size = boardWidth / columns;
  const boardHeight = size * rows;

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.page}>
        <View style={styles.bar}>
          <Text style={styles.brand}>
            PUZIVO<Text style={styles.mode}>.</Text>
          </Text>
          <Text style={styles.mode}>Relax</Text>
        </View>
        <View style={styles.heading}>
          <View style={styles.titleGroup}>
            <Text accessibilityRole="header" style={styles.title}>
              {starter.title}
            </Text>
            <Text style={styles.muted}>Tap two pieces to swap.</Text>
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
          style={[styles.board, { width: boardWidth, height: boardHeight }]}
        >
          {preview || complete ? (
            <Image
              accessibilityLabel={starter.description}
              accessible
              source={photo}
              style={{ width: boardWidth, height: boardHeight }}
            />
          ) : (
            describeTiles(game.board).map((tile) => (
              <Pressable
                key={tile.cell}
                onPress={() =>
                  setGame((current) => selectTile(current, tile.cell))
                }
                accessibilityRole="button"
                accessibilityLabel={tile.label}
                accessibilityState={{ selected: game.selected === tile.cell }}
                style={[styles.piece, { width: size, height: size }]}
              >
                <Image
                  accessible={false}
                  source={photo}
                  style={{
                    position: "absolute",
                    width: boardWidth,
                    height: boardHeight,
                    left: -tile.sourceColumn * size,
                    top: -tile.sourceRow * size,
                  }}
                />
                <View
                  pointerEvents="none"
                  style={[
                    styles.pieceEdge,
                    tile.seamRight && styles.rightEdge,
                    tile.seamBottom && styles.bottomEdge,
                    game.selected === tile.cell && styles.selected,
                  ]}
                />
              </Pressable>
            ))
          )}
        </View>

        <View style={styles.footer}>
          <Text style={styles.muted}>{starter.credit}</Text>
          {complete && (
            <>
              <Text accessibilityLiveRegion="polite" style={styles.mode}>
                Puzzle complete
              </Text>
              <Pressable
                accessibilityRole="button"
                style={[styles.button, styles.activeButton]}
                onPress={() => setGame(startFirstPlay())}
              >
                <Text style={styles.activeText}>Play again</Text>
              </Pressable>
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#101113" },
  page: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 464,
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
  board: {
    alignSelf: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    overflow: "hidden",
    borderRadius: 14,
    backgroundColor: "#263329",
  },
  piece: { overflow: "hidden" },
  pieceEdge: { ...StyleSheet.absoluteFill, borderColor: "#101113AA" },
  rightEdge: { borderRightWidth: 2 },
  bottomEdge: { borderBottomWidth: 2 },
  selected: { borderWidth: 3, borderColor: accent },
  footer: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
    marginTop: 14,
  },
});
