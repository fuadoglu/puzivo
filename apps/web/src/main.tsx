import { localeDirection } from "@puzivo/localization";
import { createRoot } from "react-dom/client";
import { LocalPlay } from "./LocalPlay";
import { playerText, webLocale } from "./player-text";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");

document.documentElement.lang = webLocale;
document.documentElement.dir = localeDirection(webLocale);

createRoot(root).render(
  <>
    <header className="site-header">
      <span className="wordmark">
        PUZIVO<span aria-hidden="true">.</span>
      </span>
      <span className="mode">{playerText.messages.relax}</span>
    </header>
    <LocalPlay />
  </>,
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
