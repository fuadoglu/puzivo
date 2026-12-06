import {
  localPhotoGrids,
  type LocalPhotoGrid,
  photoCrop,
  startLocalPhoto,
} from "@puzivo/first-play/local-photo";
import { createPuzzleSession } from "@puzivo/first-play/session";
import { useEffect, useRef, useState } from "react";
import { drawPhotoCrop, openPhoto } from "./photo-image";
import { Puzzle } from "./Puzzle";

type Round = Readonly<{
  photo: string;
  session: ReturnType<typeof createPuzzleSession>;
  restart: () => ReturnType<typeof startLocalPhoto>;
}>;

function PhotoSetup({
  onBack,
  onStart,
}: {
  onBack: () => void;
  onStart: (round: Round) => void;
}) {
  const [image, setImage] = useState<ImageBitmap | null>(null);
  const [position, setPosition] = useState(50);
  const [grid, setGrid] = useState<LocalPhotoGrid>("2x3");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const preview = useRef<HTMLCanvasElement>(null);
  const action = useRef(0);
  const crop = image ? photoCrop(image, grid, position) : null;

  useEffect(
    () => () => {
      action.current++;
    },
    [],
  );
  useEffect(() => () => image?.close(), [image]);
  useEffect(() => {
    if (image && preview.current) {
      const next = photoCrop(image, grid, position);
      if (!next) return;
      try {
        drawPhotoCrop(preview.current, image, next, 360);
      } catch {
        setMessage("Photo preview is unavailable on this browser.");
      }
    }
  }, [grid, image, position]);

  async function choosePhoto(file: File) {
    const ticket = ++action.current;
    setBusy(true);
    setMessage("");
    try {
      const decoded = await openPhoto(file);
      if (ticket !== action.current) {
        decoded.close();
        return;
      }
      setPosition(50);
      setImage(decoded);
    } catch (error) {
      if (ticket === action.current)
        setMessage(
          error instanceof Error
            ? error.message
            : "This photo could not be opened.",
        );
    } finally {
      if (ticket === action.current) setBusy(false);
    }
  }

  async function start() {
    if (!image || !crop || busy) return;
    const ticket = ++action.current;
    setBusy(true);
    setMessage("");
    try {
      const canvas = document.createElement("canvas");
      drawPhotoCrop(canvas, image, crop, 1536);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.9),
      );
      if (ticket !== action.current) return;
      if (!blob) throw new Error("Photo conversion did not complete.");
      const seed = Math.floor(Math.random() * 0xffffffff) + 1;
      const restart = () => startLocalPhoto(grid, seed);
      const photo = URL.createObjectURL(blob);
      onStart({ photo, restart, session: createPuzzleSession(restart()) });
    } catch {
      if (ticket === action.current)
        setMessage("The photo could not be prepared for play.");
    } finally {
      if (ticket === action.current) setBusy(false);
    }
  }

  return (
    <main className="game photo-setup">
      <button type="button" className="button" onClick={onBack}>
        Back to Tipsoo Lake
      </button>
      <h1>Play a local photo</h1>
      <p>Your photo stays on this device.</p>
      <label htmlFor="local-photo-file">Choose a JPEG or PNG photo</label>
      <input
        id="local-photo-file"
        type="file"
        accept="image/jpeg,image/png"
        disabled={busy}
        onChange={(event) => {
          const file = event.currentTarget.files?.item(0);
          event.currentTarget.value = "";
          if (file) void choosePhoto(file);
        }}
      />
      {image && (
        <>
          <label htmlFor="local-photo-grid">Difficulty</label>
          <select
            id="local-photo-grid"
            value={grid}
            disabled={busy}
            onChange={(event) => {
              const choice = localPhotoGrids.find(
                (item) => item === event.currentTarget.value,
              );
              if (choice) setGrid(choice);
            }}
          >
            {localPhotoGrids.map((item) => (
              <option key={item} value={item}>
                {item.replace("x", " × ")} pieces
              </option>
            ))}
          </select>
          {crop ? (
            <>
              <label htmlFor="local-photo-crop">Crop position</label>
              <input
                id="local-photo-crop"
                type="range"
                min="0"
                max="100"
                value={position}
                disabled={busy}
                onChange={(event) =>
                  setPosition(event.currentTarget.valueAsNumber)
                }
              />
              <canvas
                ref={preview}
                className="photo-preview"
                role="img"
                aria-label="Cropped photo preview"
              />
              <button
                type="button"
                className="button photo-start"
                disabled={busy}
                onClick={() => void start()}
              >
                Play photo
              </button>
            </>
          ) : (
            <p role="status">Choose a larger photo or an easier puzzle.</p>
          )}
        </>
      )}
      {busy && <p role="status">Preparing photo…</p>}
      {message && <p role="alert">{message}</p>}
    </main>
  );
}

export function LocalPlay() {
  const [choosing, setChoosing] = useState(false);
  const [round, setRound] = useState<Round | null>(null);
  useEffect(
    () => () => {
      if (round) URL.revokeObjectURL(round.photo);
    },
    [round],
  );

  function goBack() {
    setRound(null);
    setChoosing(false);
  }

  if (round) {
    return (
      <Puzzle
        key={round.photo}
        title="My photo"
        description="Your local photo"
        photoUrl={round.photo}
        session={round.session}
        restart={round.restart}
        onExit={goBack}
      />
    );
  }
  if (choosing) return <PhotoSetup onBack={goBack} onStart={setRound} />;
  return <Puzzle onChoosePhoto={() => setChoosing(true)} />;
}
