import { createRoot } from "react-dom/client";
import { LocalPlay } from "./LocalPlay";
import { PlayerLanguage, usePlayerText } from "./player-text";
import "virtual:player-palette.css";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");

function Player() {
  const { messages } = usePlayerText();
  return (
    <>
      <header className="site-header">
        <span className="wordmark">
          PUZIVO<span aria-hidden="true">.</span>
        </span>
        <span className="mode">{messages.relax}</span>
      </header>
      <LocalPlay />
    </>
  );
}

createRoot(root).render(
  <PlayerLanguage>
    <Player />
  </PlayerLanguage>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener(
    "load",
    () => {
      navigator.serviceWorker
        .register(`${import.meta.env.BASE_URL}sw.js`)
        .catch((error) => {
          // Playing the delivered page still works when offline installation is unavailable.
          console.warn("PUZIVO offline installation failed", error);
        });
    },
    { once: true },
  );
}
