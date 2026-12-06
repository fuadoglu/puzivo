import { localeDirection, resolveLocale } from "@puzivo/localization";
import { createRoot } from "react-dom/client";
import { LocalPlay } from "./LocalPlay";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");

const locale = resolveLocale({ deviceLocales: navigator.languages });
document.documentElement.lang = locale;
document.documentElement.dir = localeDirection(locale);

createRoot(root).render(
  <>
    <header className="site-header">
      <span className="wordmark">
        PUZIVO<span aria-hidden="true">.</span>
      </span>
      <span className="mode">Relax</span>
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
