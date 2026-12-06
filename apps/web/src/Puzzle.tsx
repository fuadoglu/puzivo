import {
  boardCellAt,
  describeTiles,
  isSolved,
  selectTile,
  starter,
  startFirstPlay,
  swapTiles,
} from "@puzivo/first-play";
import {
  type createPuzzleSession,
  progressMessages,
} from "@puzivo/first-play/session";
import {
  type CSSProperties,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import photo from "../../../assets/starter/tipsoo-lake.jpg";
import { firstPlaySession } from "./progress";

type PointerDrag = {
  id: number;
  source: number;
  x: number;
  y: number;
  active: boolean;
};
type Highlight = {
  source: number;
  target: number | null;
  offsetX: number;
  offsetY: number;
};

function cellAt(
  event: PointerEvent<HTMLElement>,
  columns: number,
  rows: number,
) {
  const { left, top, width, height } =
    event.currentTarget.getBoundingClientRect();
  return boardCellAt(
    event.clientX - left,
    event.clientY - top,
    width,
    height,
    columns,
    rows,
  );
}

type PuzzleProps = {
  session?: ReturnType<typeof createPuzzleSession>;
  title?: string;
  description?: string;
  photoUrl?: string;
  restart?: typeof startFirstPlay;
  onChoosePhoto?: () => void;
  onExit?: () => void;
};

export function Puzzle({
  session = firstPlaySession,
  title = starter.title,
  description = starter.description,
  photoUrl = photo,
  restart = startFirstPlay,
  onChoosePhoto,
  onExit,
}: PuzzleProps) {
  const { game, phase } = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
  );
  const blocked = phase === "loading" || phase === "saving";
  const [preview, setPreview] = useState(false);
  const [hand, setHand] = useState<"left" | "right">("right");
  const [compact, setCompact] = useState(false);
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const gesture = useRef<PointerDrag | null>(null);
  const suppressClick = useRef(false);
  const complete = isSolved(game.board);
  const { columns, rows } = game.board.grid;
  const replayButton = useRef<HTMLButtonElement>(null);
  const board = useRef<HTMLElement>(null);

  useEffect(() => {
    void session.load();
  }, [session]);

  useEffect(() => {
    if (complete) replayButton.current?.focus();
  }, [complete]);

  useEffect(() => {
    function cancelDrag(event: KeyboardEvent) {
      if (event.key !== "Escape" || !gesture.current) return;
      gesture.current = null;
      setHighlight(null);
      suppressClick.current = true;
      event.preventDefault();
    }

    // A pointer press on a button can move focus outside the board in WebKit.
    window.addEventListener("keydown", cancelDrag);
    return () => window.removeEventListener("keydown", cancelDrag);
  }, []);

  function clearGesture(id: number) {
    if (gesture.current?.id !== id) return;
    gesture.current = null;
    setHighlight(null);
  }

  function handlePointerDown(event: PointerEvent<HTMLElement>) {
    if (!event.isPrimary) {
      const active = gesture.current;
      if (active) {
        clearGesture(active.id);
        suppressClick.current = true;
      }
      return;
    }
    if (blocked || complete || preview || event.button !== 0) return;
    const source = cellAt(event, columns, rows);
    if (source === null) return;
    suppressClick.current = false;
    gesture.current = {
      id: event.pointerId,
      source,
      x: event.clientX,
      y: event.clientY,
      active: false,
    };
  }

  function handlePointerMove(event: PointerEvent<HTMLElement>) {
    const drag = gesture.current;
    if (!drag || drag.id !== event.pointerId) return;
    if (!drag.active) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 8)
        return;
      drag.active = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setHighlight({
      source: drag.source,
      target: cellAt(event, columns, rows),
      offsetX: event.clientX - drag.x,
      offsetY: event.clientY - drag.y - 12,
    });
  }

  function handlePointerUp(event: PointerEvent<HTMLElement>) {
    const drag = gesture.current;
    if (!drag || drag.id !== event.pointerId) return;
    const target = cellAt(event, columns, rows);
    clearGesture(event.pointerId);
    if (!drag.active) return;
    suppressClick.current = true;
    if (target !== null)
      void session.change((current) => swapTiles(current, drag.source, target));
  }

  function togglePreview() {
    gesture.current = null;
    setHighlight(null);
    setPreview((open) => !open);
  }

  return (
    <>
      <main className="game" data-hand={hand} data-compact={compact}>
        <section className="game-heading" aria-labelledby="puzzle-title">
          <div>
            <h1 id="puzzle-title">{title}</h1>
            <p id="puzzle-instructions">Tap two pieces or drag one to swap.</p>
          </div>
          {!complete && (
            <button
              className="button preview"
              type="button"
              aria-pressed={preview}
              onClick={togglePreview}
            >
              {preview ? "Back to puzzle" : "Preview"}
            </button>
          )}
        </section>

        <section
          ref={board}
          aria-label="Photo puzzle"
          aria-describedby="puzzle-instructions"
          className="board"
          style={{ "--columns": columns, "--rows": rows } as CSSProperties}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={(event) => {
            if (!gesture.current?.active) clearGesture(event.pointerId);
          }}
          onPointerCancel={(event) => clearGesture(event.pointerId)}
          onLostPointerCapture={(event) => clearGesture(event.pointerId)}
        >
          {complete || preview ? (
            <img className="picture" src={photoUrl} alt={description} />
          ) : (
            describeTiles(game.board).map((tile) => (
              <button
                key={tile.cell}
                type="button"
                className="piece"
                aria-label={tile.label}
                aria-pressed={game.selected === tile.cell}
                aria-disabled={blocked}
                data-cell={tile.cell}
                data-piece={tile.piece}
                data-source={highlight?.source === tile.cell}
                data-target={
                  highlight?.target === tile.cell &&
                  highlight.source !== tile.cell
                }
                data-seam-right={tile.seamRight}
                data-seam-bottom={tile.seamBottom}
                style={{
                  ...(highlight?.source === tile.cell && {
                    translate: `${highlight.offsetX}px ${highlight.offsetY}px`,
                  }),
                  backgroundImage: `url("${photoUrl}")`,
                  backgroundPosition: `${(tile.sourceColumn / (columns - 1)) * 100}% ${(tile.sourceRow / (rows - 1)) * 100}%`,
                }}
                onClick={(event) => {
                  if (event.detail > 0 && suppressClick.current) {
                    suppressClick.current = false;
                    return;
                  }
                  void session.change((current) =>
                    selectTile(current, tile.cell),
                  );
                }}
              />
            ))
          )}
        </section>

        {!complete && (
          <div className="board-controls">
            <button
              className="button"
              type="button"
              aria-label={
                hand === "left"
                  ? "Use right-hand layout"
                  : "Use left-hand layout"
              }
              onClick={() =>
                setHand((current) => (current === "left" ? "right" : "left"))
              }
            >
              {hand === "left" ? "Left hand" : "Right hand"}
            </button>
            <button
              className="button"
              type="button"
              aria-pressed={compact}
              onClick={() => setCompact((current) => !current)}
            >
              Compact board
            </button>
          </div>
        )}

        {progressMessages[phase] && (
          <p className="progress-message" role="status">
            {progressMessages[phase]}
          </p>
        )}

        <div className="game-footer">
          {!onExit && <p>{starter.credit}</p>}
          <div role="status" className="outcome">
            {complete && "Puzzle complete"}
          </div>
          {complete && (
            <button
              ref={replayButton}
              className="button replay"
              type="button"
              onClick={async () => {
                await session.change(restart);
                requestAnimationFrame(() =>
                  board.current?.querySelector("button")?.focus(),
                );
              }}
            >
              Play again
            </button>
          )}
        </div>
      </main>
      {(onChoosePhoto || onExit) && (
        <div className="photo-navigation">
          <button
            className="button"
            type="button"
            onClick={onChoosePhoto ?? onExit}
          >
            {onChoosePhoto ? "Play your own photo" : "Back to Tipsoo Lake"}
          </button>
        </div>
      )}
    </>
  );
}
