import {
  boardCellAt,
  describeTiles,
  selectTile,
  starter,
  startFirstPlay,
  swapTiles,
} from "@puzivo/first-play";
import {
  type createPuzzleSession,
  puzzleCompletion,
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
import { usePlayerText } from "./player-text";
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
  credit?: string;
  photoUrl?: string;
  restart?: typeof startFirstPlay;
  onChoosePhoto?: () => void;
  onBrowse?: () => void;
  onExit?: () => void;
  exitLabel?: string;
};

export function Puzzle({
  session = firstPlaySession,
  title = starter.title,
  description,
  credit,
  photoUrl = photo,
  restart = startFirstPlay,
  onChoosePhoto,
  onBrowse,
  onExit,
  exitLabel,
}: PuzzleProps) {
  const playerText = usePlayerText();
  const { messages } = playerText;
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const { game, phase } = snapshot;
  const announcement = playerText.progress(phase);
  const blocked = phase === "loading" || phase === "saving";
  const [preview, setPreview] = useState(false);
  const [hand, setHand] = useState<"left" | "right">("right");
  const [compact, setCompact] = useState(false);
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const gesture = useRef<PointerDrag | null>(null);
  const interruptedPointers = useRef(new Set<number>());
  const suppressClick = useRef(false);
  const completion = puzzleCompletion(snapshot);
  const solved = completion !== "playing";
  const attribution = credit ?? (onExit ? null : messages.starterCredit);
  const { columns, rows } = game.board.grid;
  const replayButton = useRef<HTMLButtonElement>(null);
  const board = useRef<HTMLElement>(null);

  useEffect(() => {
    void session.load();
  }, [session]);

  useEffect(() => {
    if (solved) replayButton.current?.focus();
  }, [solved]);

  useEffect(() => {
    function cancelDrag() {
      gesture.current = null;
      setHighlight(null);
      suppressClick.current = true;
    }

    function cancelOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || !gesture.current) return;
      cancelDrag();
      event.preventDefault();
    }

    function cancelOnAdditionalPointer(event: globalThis.PointerEvent) {
      const pointers = interruptedPointers.current;
      const drag = gesture.current;
      if (pointers.size > 0) {
        pointers.add(event.pointerId);
      } else if (drag && event.pointerId !== drag.id) {
        pointers.add(drag.id);
        pointers.add(event.pointerId);
        cancelDrag();
      }
    }

    function releaseInterruptedPointer(event: globalThis.PointerEvent) {
      interruptedPointers.current.delete(event.pointerId);
    }

    function cancelOnBlur() {
      interruptedPointers.current.clear();
      if (gesture.current) cancelDrag();
    }

    // A pointer press on a button can move focus outside the board in WebKit.
    window.addEventListener("keydown", cancelOnEscape);
    // An additional contact can start outside the board or use another device.
    window.addEventListener("pointerdown", cancelOnAdditionalPointer, true);
    window.addEventListener("pointerup", releaseInterruptedPointer, true);
    window.addEventListener("pointercancel", releaseInterruptedPointer, true);
    window.addEventListener("blur", cancelOnBlur);
    return () => {
      window.removeEventListener("keydown", cancelOnEscape);
      window.removeEventListener(
        "pointerdown",
        cancelOnAdditionalPointer,
        true,
      );
      window.removeEventListener("pointerup", releaseInterruptedPointer, true);
      window.removeEventListener(
        "pointercancel",
        releaseInterruptedPointer,
        true,
      );
      window.removeEventListener("blur", cancelOnBlur);
    };
  }, []);

  function clearGesture(id: number) {
    if (gesture.current?.id !== id) return;
    gesture.current = null;
    setHighlight(null);
  }

  function handlePointerDown(event: PointerEvent<HTMLElement>) {
    if (
      interruptedPointers.current.size > 0 ||
      !event.isPrimary ||
      blocked ||
      solved ||
      preview ||
      event.button !== 0
    )
      return;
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
            <h1 id="puzzle-title" tabIndex={-1}>
              {title}
            </h1>
            <p id="puzzle-instructions">{messages.swapInstructions}</p>
          </div>
          {!solved && (
            <button
              className="button preview"
              type="button"
              aria-pressed={preview}
              onClick={togglePreview}
            >
              {preview ? messages.backToPuzzle : messages.preview}
            </button>
          )}
        </section>

        <section
          ref={board}
          aria-label={messages.photoPuzzle}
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
          {solved || preview ? (
            <img
              className="picture"
              src={photoUrl}
              alt={description ?? messages.starterDescription}
            />
          ) : (
            describeTiles(game.board).map((tile) => (
              <button
                key={tile.cell}
                type="button"
                className="piece"
                aria-label={playerText.tileLocation(
                  tile.piece + 1,
                  Math.floor(tile.cell / columns) + 1,
                  (tile.cell % columns) + 1,
                )}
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
                  if (event.detail > 0 && suppressClick.current) return;
                  void session.change((current) =>
                    selectTile(current, tile.cell),
                  );
                }}
              />
            ))
          )}
        </section>

        {!solved && (
          <div className="board-controls">
            <button
              className="button"
              type="button"
              onClick={() =>
                setHand((current) => (current === "left" ? "right" : "left"))
              }
            >
              {hand === "left" ? messages.rightHand : messages.leftHand}
            </button>
            <button
              className="button"
              type="button"
              aria-pressed={compact}
              onClick={() => setCompact((current) => !current)}
            >
              {messages.compactBoard}
            </button>
          </div>
        )}

        {announcement && (
          <p className="progress-message" role="status">
            {announcement}
          </p>
        )}

        <div className="game-footer">
          {attribution && <p>{attribution}</p>}
          <div role="status" className="outcome">
            {completion === "complete" && messages.puzzleComplete}
          </div>
          {solved && (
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
              {messages.playAgain}
            </button>
          )}
        </div>
      </main>
      {(onChoosePhoto || onBrowse || onExit) && (
        <div className="photo-navigation">
          {(onChoosePhoto || onExit) && (
            <button
              className="button"
              type="button"
              onClick={onChoosePhoto ?? onExit}
            >
              {onChoosePhoto
                ? messages.playOwnPhoto
                : (exitLabel ?? messages.backToStarter)}
            </button>
          )}
          {onBrowse && (
            <button className="button" type="button" onClick={onBrowse}>
              {messages.offlineCatalog}
            </button>
          )}
        </div>
      )}
    </>
  );
}
