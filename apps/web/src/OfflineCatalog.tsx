import { startLocalPhoto } from "@puzivo/first-play/local-photo";
import { createPuzzleSession } from "@puzivo/first-play/session";
import { useState } from "react";
import {
  type CatalogPhoto,
  offlineCatalog,
} from "../../../assets/starter/catalog";
import { usePlayerText } from "./player-text";
import { openProgress } from "./progress";
import { Puzzle } from "./Puzzle";

export function OfflineCatalog({
  onBack,
  onSelect,
}: {
  onBack: () => void;
  onSelect: (photo: CatalogPhoto) => void;
}) {
  const { messages } = usePlayerText();
  return (
    <main className="game">
      <section className="game-heading">
        <h1 tabIndex={-1}>{messages.offlineCatalog}</h1>
        <button className="button" type="button" onClick={onBack}>
          {messages.backToStarter}
        </button>
      </section>
      <ul className="offline-catalog">
        {offlineCatalog.map((photo) => (
          <li key={photo.id}>
            <button
              className="button catalog-photo"
              type="button"
              onClick={() => onSelect(photo)}
            >
              <img
                src={photo.thumbnail}
                alt=""
                width="120"
                height="180"
                loading="lazy"
                decoding="async"
              />
              <span>{photo.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}

export function CatalogPuzzle({
  photo,
  onBack,
}: {
  photo: CatalogPhoto;
  onBack: () => void;
}) {
  const { messages } = usePlayerText();
  const restart = () => startLocalPhoto("2x3", photo.seed);
  const [session] = useState(() =>
    createPuzzleSession(restart(), () => openProgress(photo.progressKey)),
  );
  return (
    <Puzzle
      title={photo.title}
      description={photo.alt}
      credit={photo.credit}
      photoUrl={photo.image}
      restart={restart}
      session={session}
      onExit={onBack}
      exitLabel={messages.backToCatalog}
    />
  );
}
