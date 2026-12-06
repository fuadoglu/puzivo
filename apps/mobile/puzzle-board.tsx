import { boardCellAt, describeTiles, type FirstPlay } from "@puzivo/first-play";
import {
  Image,
  type ImageSourcePropType,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import {
  GestureDetector,
  type NativeGesture,
  usePanGesture,
} from "react-native-gesture-handler";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import {
  photoControls,
  playerPalettes,
} from "../../assets/design/player-palette";
import photo from "../../assets/starter/tipsoo-lake.jpg";
import { usePlayerAppearance } from "./player-appearance";
import { usePlayerText } from "./player-text";

type Tile = ReturnType<typeof describeTiles>[number];
type Drag = {
  source: number;
  target: number | null;
  dx: number;
  dy: number;
};

type BoardProps = {
  game: FirstPlay;
  size: number;
  frozen: boolean;
  blocked: boolean;
  source?: ImageSourcePropType;
  description?: string;
  scroll: NativeGesture;
  onSelect: (cell: number) => void;
  onSwap: (source: number, target: number) => void;
};

function Piece({
  tile,
  selected,
  blocked,
  size,
  columns,
  rows,
  drag,
  source,
  onSelect,
}: {
  tile: Tile;
  selected: boolean;
  blocked: boolean;
  size: number;
  columns: number;
  rows: number;
  drag: SharedValue<Drag | null>;
  source: ImageSourcePropType;
  onSelect: BoardProps["onSelect"];
}) {
  const playerText = usePlayerText();
  const left = (tile.cell % columns) * size;
  const top = Math.floor(tile.cell / columns) * size;
  const moving = useAnimatedStyle(() => {
    const active = drag.value;
    const lifted = active?.source === tile.cell;
    return {
      zIndex: lifted ? 1 : 0,
      transform: [
        { translateX: lifted ? active.dx : 0 },
        { translateY: lifted ? active.dy : 0 },
      ],
    };
  });
  const target = useAnimatedStyle(() => ({
    opacity:
      drag.value?.target === tile.cell && drag.value.source !== tile.cell
        ? 1
        : 0,
  }));
  return (
    <Animated.View
      style={[styles.piece, { left, top, width: size, height: size }, moving]}
    >
      <Pressable
        testID={`starter-piece-${tile.cell}`}
        onPress={() => onSelect(tile.cell)}
        disabled={blocked}
        accessibilityRole="button"
        accessibilityLabel={playerText.tileLocation(
          tile.piece + 1,
          Math.floor(tile.cell / columns) + 1,
          (tile.cell % columns) + 1,
        )}
        accessibilityState={{ selected, disabled: blocked }}
        style={styles.touch}
      >
        <Image
          accessible={false}
          source={source}
          style={{
            position: "absolute",
            width: columns * size,
            height: rows * size,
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
            selected && styles.selected,
          ]}
        />
        <Animated.View pointerEvents="none" style={[styles.target, target]} />
      </Pressable>
    </Animated.View>
  );
}

export function PuzzleBoard({
  game,
  size,
  frozen,
  blocked,
  source = photo,
  description,
  scroll,
  onSelect,
  onSwap,
}: BoardProps) {
  const { messages } = usePlayerText();
  const { board: backgroundColor } = playerPalettes[usePlayerAppearance()];
  const { columns, rows } = game.board.grid;
  const width = size * columns;
  const height = size * rows;
  const start = useSharedValue<{ source: number; x: number; y: number } | null>(
    null,
  );
  const drag = useSharedValue<Drag | null>(null);
  function track(event: { x: number; y: number }) {
    "worklet";
    const origin = start.value;
    if (!origin) return;
    drag.value = {
      source: origin.source,
      target: boardCellAt(event.x, event.y, width, height, columns, rows),
      dx: event.x - origin.x,
      dy: event.y - origin.y - Math.min(12, size / 5),
    };
  }
  const pan = usePanGesture({
    enabled: !frozen && !blocked,
    minDistance: 8,
    block: scroll,
    maxPointers: 1,
    shouldCancelWhenOutside: false,
    onBegin: (event) => {
      "worklet";
      const source = boardCellAt(
        event.x,
        event.y,
        width,
        height,
        columns,
        rows,
      );
      start.value = source === null ? null : { source, x: event.x, y: event.y };
    },
    onTouchesDown: (event) => {
      "worklet";
      if (event.numberOfTouches <= 1) return;
      start.value = null;
      drag.value = null;
    },
    onActivate: track,
    onUpdate: track,
    onDeactivate: (event) => {
      "worklet";
      const origin = start.value;
      const target = boardCellAt(
        event.x,
        event.y,
        width,
        height,
        columns,
        rows,
      );
      if (
        !event.canceled &&
        origin &&
        target !== null &&
        target !== origin.source
      )
        scheduleOnRN(onSwap, origin.source, target);
    },
    onFinalize: () => {
      "worklet";
      start.value = null;
      drag.value = null;
    },
  });

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        testID="starter-board"
        style={[styles.board, { width, height, backgroundColor }]}
      >
        {frozen ? (
          <Image
            accessibilityLabel={description ?? messages.starterDescription}
            accessible
            source={source}
            style={{ width, height }}
          />
        ) : (
          describeTiles(game.board).map((tile) => (
            <Piece
              key={tile.cell}
              tile={tile}
              selected={game.selected === tile.cell}
              blocked={blocked}
              size={size}
              columns={columns}
              rows={rows}
              drag={drag}
              source={source}
              onSelect={onSelect}
            />
          ))
        )}
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  board: {
    direction: "ltr",
    overflow: "hidden",
    borderRadius: 14,
  },
  piece: { position: "absolute", overflow: "hidden" },
  touch: { flex: 1 },
  pieceEdge: { ...StyleSheet.absoluteFill, borderColor: photoControls.seam },
  rightEdge: { borderRightWidth: 2 },
  bottomEdge: { borderBottomWidth: 2 },
  selected: { borderWidth: 3, borderColor: photoControls.highlight },
  target: {
    ...StyleSheet.absoluteFill,
    borderWidth: 3,
    borderColor: photoControls.focus,
    borderStyle: "dashed",
  },
});
