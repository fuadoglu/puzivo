import {
  localPhotoGrids,
  type LocalPhotoGrid,
  localPhotoGridSize,
  photoCrop,
  startLocalPhoto,
} from "@puzivo/first-play/local-photo";
import { createPuzzleSession } from "@puzivo/first-play/session";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { offlineCatalog } from "../../../assets/starter/catalog";
import { CatalogPuzzle, OfflineCatalog } from "./OfflineCatalog";
import { drawPhotoCrop, openPhoto } from "./photo-image";
import { usePlayerText } from "./player-text";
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
  const playerText = usePlayerText();
  const { messages } = playerText;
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
        setMessage(messages.photoPreviewUnavailable);
      }
    }
  }, [grid, image, messages, position]);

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
        setMessage(playerText.photoOpenError(error));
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
        setMessage(messages.photoPreparationFailed);
    } finally {
      if (ticket === action.current) setBusy(false);
    }
  }

  return (
    <main className="game photo-setup">
      <button type="button" className="button" onClick={onBack}>
        {messages.backToStarter}
      </button>
      <h1 tabIndex={-1}>{messages.playLocalPhoto}</h1>
      <p>{messages.localPhotoNotice}</p>
      <label htmlFor="local-photo-file">{messages.chooseWebPhoto}</label>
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
          <label htmlFor="local-photo-grid">{messages.difficulty}</label>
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
            {localPhotoGrids.map((item) => {
              const { columns, rows } = localPhotoGridSize(item);
              return (
                <option key={item} value={item}>
                  {playerText.gridSize(columns, rows, true)}
                </option>
              );
            })}
          </select>
          {crop ? (
            <>
              <label htmlFor="local-photo-crop">{messages.cropPosition}</label>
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
                aria-label={messages.cropPreview}
              />
              <button
                type="button"
                className="button photo-start"
                disabled={busy}
                onClick={() => void start()}
              >
                {messages.playPhoto}
              </button>
            </>
          ) : (
            <p role="status">{messages.photoTooSmall}</p>
          )}
        </>
      )}
      {busy && <p role="status">{messages.preparingPhoto}</p>}
      {message && <p role="alert">{message}</p>}
    </main>
  );
}

function readCatalogRoute() {
  return new URLSearchParams(window.location.search).get("offline");
}

export function LocalPlay() {
  const { messages } = usePlayerText();
  const [choosing, setChoosing] = useState(false);
  const [round, setRound] = useState<Round | null>(null);
  const [catalogRoute, setCatalogRoute] = useState(readCatalogRoute);
  const screen =
    catalogRoute ?? round?.photo ?? (choosing ? "photo-setup" : null);
  const previousScreen = useRef(screen);
  useLayoutEffect(() => {
    if (previousScreen.current === screen) return;
    previousScreen.current = screen;
    window.scrollTo(0, 0);
    document
      .querySelector<HTMLElement>("main h1")
      ?.focus({ preventScroll: true });
  }, [screen]);
  useEffect(() => {
    function followHistory() {
      setRound(null);
      setChoosing(false);
      setCatalogRoute(readCatalogRoute());
    }
    window.addEventListener("popstate", followHistory);
    return () => window.removeEventListener("popstate", followHistory);
  }, []);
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

  function navigateCatalog(id: string | null) {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("offline", id);
    else url.searchParams.delete("offline");
    window.history.pushState(null, "", url);
    setCatalogRoute(id);
  }

  if (catalogRoute === "all") {
    return (
      <OfflineCatalog
        onBack={() => navigateCatalog(null)}
        onSelect={(photo) =>
          navigateCatalog(photo.id === "tipsoo-lake" ? null : photo.id)
        }
      />
    );
  }
  const catalogPhoto = offlineCatalog.find(
    (photo) => photo.id === catalogRoute && photo.id !== "tipsoo-lake",
  );
  if (catalogPhoto) {
    return (
      <CatalogPuzzle
        key={catalogPhoto.progressKey}
        photo={catalogPhoto}
        onBack={() => navigateCatalog("all")}
      />
    );
  }
  if (round) {
    return (
      <Puzzle
        key={round.photo}
        title={messages.myPhoto}
        description={messages.localPhotoDescription}
        photoUrl={round.photo}
        session={round.session}
        restart={round.restart}
        onExit={goBack}
      />
    );
  }
  if (choosing) return <PhotoSetup onBack={goBack} onStart={setRound} />;
  return (
    <Puzzle
      onChoosePhoto={() => setChoosing(true)}
      onBrowse={() => navigateCatalog("all")}
    />
  );
}
